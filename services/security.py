import os
import re
import hmac
import secrets

from fastapi import (
    HTTPException,
    Request,
    Response
)


# настройки окружения
DEV = os.getenv("APP_ENV") == "development"

SECURE = (
    os.getenv("COOKIE_SECURE", "true").lower()
    != "false"
)

ORIGIN = os.environ["SITE_ORIGIN"].strip().rstrip("/")

KEY = bytes.fromhex(
    os.environ["CSRF_KEY"]
)


# проверка длины секретного ключа
if len(KEY) != 32:
    raise RuntimeError(
        "CSRF_KEY должен содержать 32 байта"
    )


# запрет небезопасных Cookie в production
if not SECURE and not DEV:
    raise RuntimeError(
        "В production требуется COOKIE_SECURE=true"
    )


# проверка адреса сайта при использовании HTTPS
if SECURE and not re.fullmatch(
    r"https://[a-zA-Z0-9.-]+(:[0-9]+)?",
    ORIGIN
):
    raise RuntimeError(
        "Проверьте SITE_ORIGIN"
    )


# разрешение HTTP только для локальной разработки
if not SECURE and not re.fullmatch(
    r"http://(localhost|127\.0\.0\.1)(:[0-9]+)?",
    ORIGIN
):
    raise RuntimeError(
        "Проверьте SITE_ORIGIN"
    )


# настройки Cookie
PREFIX = "__Host-" if SECURE else ""

AUTH = PREFIX + "tarkov_token"
CSRF = PREFIX + "tarkov_csrf"

MAX_AGE = 30 * 24 * 60 * 60

OPTIONS = {
    "path": "/",
    "secure": SECURE,
    "httponly": True,
    "samesite": "lax"
}


# формат токена авторизации
TOKEN = re.compile(
    r"[A-Za-z0-9_-]{43}"
)


# получение токена авторизации
def get_auth_token(request: Request) -> str | None:

    token = request.cookies.get(
        AUTH,
        ""
    )

    if not TOKEN.fullmatch(token):
        return None

    return token


# установка Cookie авторизации
def set_auth_cookie(
    response: Response,
    token: str
):

    if not TOKEN.fullmatch(token):
        raise HTTPException(
            status_code=502,
            detail="Некорректный токен API"
        )

    response.set_cookie(
        key=AUTH,
        value=token,
        max_age=MAX_AGE,
        **OPTIONS
    )

    # удаление старой CSRF Cookie
    # после успешной авторизации

    response.delete_cookie(
        key=CSRF,
        **OPTIONS
    )


# удаление Cookie авторизации и CSRF
def clear_cookies(response: Response):

    response.delete_cookie(
        key=AUTH,
        **OPTIONS
    )

    response.delete_cookie(
        key=CSRF,
        **OPTIONS
    )


# формирование CSRF-подписи
# с привязкой к текущему сеансу
def sign(
    request: Request,
    nonce: str
) -> str:

    session = get_auth_token(request) or "guest"

    message = f"{session}:{nonce}".encode()

    return hmac.digest(
        KEY,
        message,
        "sha256"
    ).hex()


# формирование данных защиты HTML-форм
def form_context(request: Request) -> dict:

    nonce = request.cookies.get(
        CSRF,
        ""
    )

    # создание случайного значения
    # при отсутствии корректной Cookie

    if not TOKEN.fullmatch(nonce):

        nonce = secrets.token_urlsafe(32)

        request.state.new_nonce = nonce

    return {
        "csrf_token": sign(request, nonce)
    }


# сохранение новой CSRF Cookie
def save_csrf_cookie(
    request: Request,
    response: Response
):

    nonce = getattr(
        request.state,
        "new_nonce",
        None
    )

    if nonce:

        response.set_cookie(
            key=CSRF,
            value=nonce,
            **OPTIONS
        )


# проверка защиты CSRF
async def require_csrf(request: Request):

    # безопасные методы не требуют CSRF-токена

    if request.method in {
        "GET",
        "HEAD",
        "OPTIONS"
    }:
        return

    denied = HTTPException(
        status_code=403,
        detail="Обновите страницу и повторите действие"
    )

    # проверка источника запроса

    if request.headers.getlist("origin") != [ORIGIN]:
        raise denied

    # получение CSRF Cookie

    nonce = request.cookies.get(
        CSRF,
        ""
    )

    if not TOKEN.fullmatch(nonce):
        raise denied

    # получение токена из HTTP-заголовка
    # для запросов JavaScript

    values = request.headers.getlist(
        "x-csrf-token"
    )

    # получение токена из обычной HTML-формы

    if not values:

        form = await request.form()

        values = form.getlist("csrf_token")

    # запрет отсутствующих и повторяющихся токенов

    if (
        len(values) != 1
        or not isinstance(values[0], str)
    ):
        raise denied

    token = values[0]

    # проверка формата подписи

    if not re.fullmatch(
        r"[a-f0-9]{64}",
        token
    ):
        raise denied

    # проверка подлинности подписи

    if not hmac.compare_digest(
        token,
        sign(request, nonce)
    ):
        raise denied


# запрет кэширования
def disable_cache(response: Response):

    response.headers["Cache-Control"] = "no-store"


# установка защитных HTTP-заголовков
def set_security_headers(response: Response):

    response.headers.update({

        # политика безопасности содержимого

        "Content-Security-Policy": (
            "default-src 'self'; "
            "base-uri 'none'; "
            "object-src 'none'; "
            "frame-ancestors 'none'; "
            "form-action 'self'; "
            "img-src 'self' https://xrfoxyxr.ru/file/xrlogo.png"
        ),

        # запрет определения альтернативного MIME-типа

        "X-Content-Type-Options": "nosniff",

        # запрет отображения сайта внутри iframe

        "X-Frame-Options": "DENY",

        # ограничение передачи Referer

        "Referrer-Policy": "same-origin",

        # ограничение доступа к устройствам

        "Permissions-Policy": (
            "camera=(), "
            "microphone=(), "
            "geolocation=()"
        )
    })

