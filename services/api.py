import os
import re

from contextlib import asynccontextmanager

import httpx

from fastapi import (
    FastAPI,
    HTTPException,
    Request
)


# Разрешённые маршруты внутреннего API
# Произвольные адреса не принимаются

ROUTES = {

    # Авторизация

    "login": ("POST", "auth/login"),
    "logout": ("POST", "auth/logout"),
    "me": ("GET", "auth/me"),

    # Сезоны

    "seasons": ("GET", "seasons"),
    "season": ("GET", "seasons/{id}"),
    "create_season": ("POST", "seasons"),
    "update_season": ("PATCH", "seasons/{id}"),
    "delete_season": ("DELETE", "seasons/{id}"),

    # Документы

    "documents": ("GET", "documents"),
    "document": ("GET", "documents/{id}"),
    "create_document": ("POST", "documents"),
    "update_document": ("PATCH", "documents/{id}"),
    "delete_document": ("DELETE", "documents/{id}"),

    # Страницы

    "pages": ("GET", "seasons/{id}/pages"),
    "page": ("GET", "pages/{id}"),
    "create_page": ("POST", "seasons/{id}/pages"),
    "update_page": ("PATCH", "pages/{id}"),
    "delete_page": ("DELETE", "pages/{id}"),

    # Предметы

    "items": ("GET", "pages/{id}/items"),
    "item": ("GET", "items/{id}"),
    "create_item": ("POST", "pages/{id}/items"),
    "update_item": ("PATCH", "items/{id}"),
    "delete_item": ("DELETE", "items/{id}"),

    # Стоимость предметов

    "item_documents": (
        "GET",
        "items/{id}/documents"
    ),

    "set_item_documents": (
        "PUT",
        "items/{id}/documents"
    ),

    # Пользовательский трекер

    "tracker": ("GET", "tracker/{id}")
}

# Безопасные сообщения об ошибках API

ERRORS = {

    400: "Некорректный запрос",
    401: "Необходима авторизация",
    403: "Доступ запрещён",
    404: "Запись не найдена",
    409: "Запись уже существует или используется",
    422: "Проверьте введённые данные",
    429: "Слишком много запросов",
    500: "Внутренняя ошибка API",
    502: "Ошибка соединения с API",
    503: "Сервис временно недоступен",
    504: "API не ответил вовремя"

}


# Инициализация HTTP-клиента
# при запуске приложения

@asynccontextmanager
async def api_lifespan(app: FastAPI):

    # Получение адреса API из окружения

    url = httpx.URL(
        os.environ["API_URL"].strip()
    )

    # Проверка корректности базового адреса

    if (
        url.scheme not in {"http", "https"}
        or not url.host
        or url.userinfo
        or url.query
        or url.fragment
        or url.path != "/"
    ):

        raise RuntimeError(
            "Проверьте API_URL"
        )

    # Создание общего асинхронного HTTP-клиента

    async with httpx.AsyncClient(

        base_url=url,

        # Ограничение времени ожидания

        timeout=httpx.Timeout(
            10,
            connect=3,
            pool=3
        ),

        # Ограничение количества соединений

        limits=httpx.Limits(
            max_connections=20,
            max_keepalive_connections=10
        ),

        # Запрет автоматических перенаправлений

        follow_redirects=False,

        # Игнорирование системных настроек прокси

        trust_env=False

    ) as client:

        # Сохранение клиента в состоянии приложения

        app.state.api = client

        yield

    # После завершения приложения соединения
    # автоматически закрываются


# Выполнение запроса к внутреннему API

async def api_request(
    request: Request,
    operation: str,
    resource_id: int | None = None,
    *,
    data: dict | None = None,
    token: str | None = None
):

    # Получение метода и маршрута
    # из белого списка

    method, path = ROUTES[operation]

    # Проверка идентификатора ресурса

    if "{id}" in path:

        if (
            type(resource_id) is not int
            or not 0 < resource_id < 2**64
        ):

            raise HTTPException(
                status_code=422,
                detail="Некорректный идентификатор"
            )

        path = path.format(
            id=resource_id
        )

    elif resource_id is not None:

        raise ValueError(
            "Этот маршрут не принимает идентификатор"
        )

    # Формирование заголовков текущего запроса

    headers = {
        "Accept": "application/json"
    }

    # Передача токена только для маршрутов,
    # требующих авторизации

    if (
        operation == "me"
        or (
            method != "GET"
            and operation != "login"
        )
    ):

        # Проверка наличия и формата токена

        if (
            not token
            or not re.fullmatch(
                r"[A-Za-z0-9_-]{43}",
                token
            )
        ):

            raise HTTPException(
                status_code=401,
                detail=ERRORS[401]
            )

        headers["Authorization"] = (
            f"Bearer {token}"
        )

    # Получение общего HTTP-клиента

    client = request.app.state.api

    # Формирование независимого запроса
    # без наследования Cookie других пользователей

    outgoing = httpx.Request(
        method,
        client.base_url.join(
            "/tarkov/" + path
        ),
        headers=headers,
        json=data
    )

    # Выполнение запроса

    try:

        response = await client.send(
            outgoing
        )

    except httpx.TimeoutException:

        raise HTTPException(
            status_code=504,
            detail="API не ответил вовремя"
        ) from None

    except httpx.RequestError:

        raise HTTPException(
            status_code=502,
            detail="Ошибка связи с API"
        ) from None

    # Получение HTTP-статуса

    status = response.status_code

    # Обработка ожидаемых ошибок API

    if status in ERRORS:

        message = ERRORS[status]

        # Отдельное сообщение при ошибке входа

        if operation == "login" and status == 401:

            message = "Неверный логин или пароль"

        # Запрет кэширования ошибок

        extra = {
            "Cache-Control": "no-store"
        }

        # Получение времени ожидания
        # при превышении лимита запросов

        retry = response.headers.get(
            "Retry-After",
            ""
        )

        if (
            status == 429
            and re.fullmatch(r"[0-9]{1,6}", retry)
        ):

            extra["Retry-After"] = retry

        raise HTTPException(
            status_code=status,
            detail=message,
            headers=extra
        )

    # Обработка неожиданных ответов API
    # включая перенаправления и внутренние ошибки

    if status not in (200, 201):

        raise HTTPException(
            status_code=502,
            detail="Неожиданный ответ API"
        )

    # Проверка корректности JSON

    try:

        result = response.json()

    except ValueError:

        raise HTTPException(
            status_code=502,
            detail="Некорректный ответ API"
        ) from None

    # Проверка базовой структуры ответа

    if not isinstance(result, (dict, list)):

        raise HTTPException(
            status_code=502,
            detail="Некорректный формат данных"
        )

    return result