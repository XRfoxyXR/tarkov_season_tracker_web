from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import RedirectResponse

from services.api import api_request
from services.security import (clear_cookies, form_context, get_auth_token, set_auth_cookie)
from services.errors import error_response


router = APIRouter(
    prefix="/auth",
    tags=["Авторизация"]
)


# формирование страницы авторизации
def render_login_page(
    request: Request,
    error: str | None = None,
    status_code: int = 200,
    headers: dict | None = None
):

    return request.app.state.templates.TemplateResponse(
        request=request,
        name="login.html",
        context={
            "error": error,
            **form_context(request)
        },
        status_code=status_code,
        headers=headers
    )


# получение текущего администратора
async def get_current_admin(
    request: Request
) -> dict | None:

    # получение токена авторизации

    token = get_auth_token(request)

    if not token:
        return None

    # проверка сеанса через API

    try:

        admin = await api_request(
            request,
            "me",
            token=token
        )

    except HTTPException as error:

        # отсутствие действующего сеанса

        if error.status_code == 401:
            return None

        raise

    # проверка структуры ответа API

    if (
        not isinstance(admin, dict)
        or type(admin.get("id")) is not int
        or admin["id"] <= 0
        or not isinstance(admin.get("login"), str)
        or not admin["login"]
    ):

        raise HTTPException(
            status_code=502,
            detail="Некорректный ответ API"
        )

    # возвращаем только необходимые данные

    return {
        "id": admin["id"],
        "login": admin["login"]
    }


# авторизация администратора
@router.post("/login")
async def login(request: Request):

    # проверка существующего сеанса

    if await get_current_admin(request):

        return RedirectResponse(
            "/admin",
            status_code=303
        )

    # получение данных HTML-формы

    form = await request.form()

    login = form.get("login")
    password = form.get("password")

    # проверка количества полей,
    # типов данных и допустимой длины

    if (
        len(form.getlist("login")) != 1
        or len(form.getlist("password")) != 1
        or not isinstance(login, str)
        or not 1 <= len(login.strip()) <= 64
        or not isinstance(password, str)
        or not 1 <= len(password) <= 1024
    ):

        return render_login_page(
            request,
            error="Проверьте логин и пароль",
            status_code=422
        )

    # отправка данных авторизации в API

    try:

        result = await api_request(
            request,
            "login",
            data={
                "login": login.strip(),
                "password": password
            }
        )

    except HTTPException as error:

        # повторное отображение страницы
        # с безопасным сообщением об ошибке

        return render_login_page(
            request,
            error=error.detail,
            status_code=error.status_code,
            headers=error.headers
        )

    # проверка структуры ответа API

    if (
        not isinstance(result, dict)
        or not isinstance(result.get("token"), str)
    ):

        raise HTTPException(
            status_code=502,
            detail="Некорректный ответ API"
        )

    # перенаправление в административную панель

    response = RedirectResponse(
        "/admin",
        status_code=303
    )

    # установка Cookie авторизации
    # с проверкой формата токена

    set_auth_cookie(
        response,
        result["token"]
    )

    return response


# завершение текущего сеанса
@router.post("/logout")
async def logout(request: Request):

    # получение текущего токена

    token = get_auth_token(request)

    response = RedirectResponse(
        "/login",
        status_code=303
    )

    if token:

        try:

            # завершение сеанса на стороне API

            await api_request(
                request,
                "logout",
                token=token
            )

        except HTTPException as error:

            # недействительный сеанс уже завершён

            if error.status_code != 401:

                response = error_response(
                    request=request,
                    status=error.status_code,
                    headers=error.headers,

                    message=(
                        "Локальные данные авторизации удалены. "
                        "Завершение сеанса на сервере "
                        "не подтверждено."
                    )
                )

    # удаление Cookie авторизации и CSRF

    clear_cookies(response)

    return response