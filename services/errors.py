from fastapi import Request

from fastapi.responses import (
    JSONResponse,
    PlainTextResponse
)

from services.security import (
    set_security_headers,
    disable_cache
)


# Описания HTTP-ошибок

ERRORS = {

    400: (
        "Некорректный запрос",
        "Проверьте адрес и введённые данные."
    ),

    401: (
        "Требуется авторизация",
        "Войдите в панель администратора."
    ),

    403: (
        "Доступ запрещён",
        "Откройте форму заново и проверьте права доступа."
    ),

    404: (
        "Страница не найдена",
        "Возможно, страница была удалена "
        "или указан неправильный адрес."
    ),

    405: (
        "Действие недоступно",
        "Этот адрес не поддерживает выбранный способ запроса."
    ),

    409: (
        "Конфликт данных",
        "Запись уже существует, была изменена "
        "или используется другими объектами."
    ),

    422: (
        "Некорректные данные",
        "Проверьте заполнение полей и допустимые значения."
    ),

    429: (
        "Слишком много запросов",
        "Подождите немного и повторите попытку."
    ),

    500: (
        "Внутренняя ошибка сервера",
        "При обработке запроса произошла ошибка. "
        "Попробуйте повторить действие позже."
    ),

    502: (
        "Ошибка соединения",
        "Не удалось получить корректный ответ "
        "от сервера данных."
    ),

    503: (
        "Сервис временно недоступен",
        "Попробуйте зайти немного позже."
    ),

    504: (
        "Время ожидания истекло",
        "Сервер данных не успел ответить на запрос."
    )

}


# Формирование ответа об ошибке

def error_response(
    request: Request,
    status: int,
    headers: dict | None = None,
    detail=None,
    message: str | None = None
):

    # Получение описания ошибки

    title, description = ERRORS.get(
        status,
        (
            "Ошибка",
            "Не удалось выполнить запрос."
        )
    )

    description = message or description

    path = request.url.path

    accept = request.headers.get(
        "accept",
        ""
    ).lower()


    # Определение формата ответа

    html = (
        "text/html" in accept
        and "application/json" not in accept
        and not path.startswith(
            (
                "/css/",
                "/js/",
                "/files/",
            )
        )
    )


    # Ответ для программных запросов

    if not html:

        response = JSONResponse(
            status_code=status,

            content={
                "detail": (
                    detail
                    if detail is not None and status < 500
                    else description
                )
            },

            headers=headers
        )


    # Отображение страницы ошибки

    else:

        try:

            response = request.app.state.templates.TemplateResponse(
                request=request,
                name="error.html",

                context={
                    "code": status,
                    "title": title,
                    "message": description,

                    "admin_page": (
                        path == "/admin"
                        or path.startswith("/admin/")
                    ),

                    "check_changes": (
                        status >= 500
                        and request.method == "POST"
                        and path.startswith("/admin/")
                    )
                },

                status_code=status,
                headers=headers
            )


        # Резервный ответ при ошибке шаблона

        except Exception:

            response = PlainTextResponse(
                content=f"{status} — {title}. {description}",
                status_code=status,
                headers=headers
            )


    # Заголовки безопасности

    set_security_headers(response)

    disable_cache(response)

    return response