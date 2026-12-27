import os

from pathlib import Path
from dotenv import load_dotenv

from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi import FastAPI, Request, Depends


# корневой каталог проекта
BASE_DIR = Path(__file__).resolve().parent


# загрузка переменных окружения
load_dotenv(BASE_DIR / ".env")


# сервисы
from services.api import api_lifespan
from services.security import (set_security_headers, disable_cache, save_csrf_cookie, require_csrf)
from services.errors import error_response


# маршрутизаторы
from routers.auth import (router as auth_router, get_current_admin, render_login_page)
from routers.admin import (router as admin_router, get_admin_context)
from routers.tracker import get_tracker_context


# разрешённые хосты
ALLOWED_HOSTS = [
    host.strip()
    for host in os.environ["ALLOWED_HOSTS"].split(",")
    if host.strip()
]


# проверка конфигурации разрешённых хостов
if not ALLOWED_HOSTS or "*" in ALLOWED_HOSTS:
    raise RuntimeError("Проверьте ALLOWED_HOSTS")


# каталоги статических файлов
STATIC_PATHS = ("/css/", "/js/", "/files/")


app = FastAPI(
    lifespan=api_lifespan,
    dependencies=[Depends(require_csrf)],
    docs_url=None,
    redoc_url=None,
    openapi_url=None
)


# проверка заголовка Host
app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=ALLOWED_HOSTS,
    www_redirect=False
)


# заголовки безопасности
@app.middleware("http")
async def security_middleware(request: Request, call_next):
    response = await call_next(request)

    save_csrf_cookie(request, response)

    set_security_headers(response)

    if not request.url.path.startswith(STATIC_PATHS):
        disable_cache(response)

    return response


# маршруты
app.include_router(auth_router)
app.include_router(admin_router)


# подключение статических файлов: CSS и JavaScript
app.mount("/css", StaticFiles(directory=BASE_DIR / "css"), name="css")
app.mount("/js", StaticFiles(directory=BASE_DIR / "js"), name="js")
app.mount("/files", StaticFiles(directory=BASE_DIR / "files"), name="files")


# подключение каталога с HTML страницами
templates = Jinja2Templates(directory=BASE_DIR / "html")


# общий экземпляр шаблонизатора для маршрутизаторов
app.state.templates = templates


# главная страница
@app.get("/")
async def index(
    request: Request,
    season_id: str = ""
):

    tracker = await get_tracker_context(
        request,
        season_id=season_id
    )

    return templates.TemplateResponse(
        request=request,
        name="tracker.html",
        context=tracker
    )


# административная панель
@app.get("/admin")
async def admin(
    request: Request,
    tab: str = "seasons",
    season_id: str = ""
):

    user = await get_current_admin(request)

    if not user:
        return RedirectResponse(
            "/login",
            status_code=303
        )

    dashboard = await get_admin_context(
        request,
        tab=tab,
        season_id=season_id
    )

    return templates.TemplateResponse(
        request=request,
        name="admin.html",
        context={
            "user": user,
            **dashboard
        }
    )


# авторизация
@app.get("/login")
async def login(request: Request):

    user = await get_current_admin(request)

    if user:
        return RedirectResponse(
            "/admin",
            status_code=303
        )

    return render_login_page(request)


# обработка HTTP-ошибок
@app.exception_handler(StarletteHTTPException)
async def http_error(
    request: Request,
    exc: StarletteHTTPException
):

    return error_response(
        request=request,
        status=exc.status_code,
        headers=exc.headers,
        detail=exc.detail
    )


# Обработка ошибок валидации
@app.exception_handler(RequestValidationError)
async def validation_error(
    request: Request,
    exc: RequestValidationError
):

    return error_response(
        request=request,
        status=422
    )


# Обработка непредвиденных ошибок сервера
@app.exception_handler(Exception)
async def server_error(
    request: Request,
    exc: Exception
):

    return error_response(
        request=request,
        status=500
    )