import re

from urllib.parse import urlencode

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import RedirectResponse, Response

from routers.auth import get_current_admin
from routers.tracker import get_tracker_context

from services.api import api_request
from services.security import form_context, get_auth_token


router = APIRouter(
    prefix="/admin",
    tags=["Управление"]
)


# разрешённые действия административной панели
# название операции: (вкладка, идентификатор ресурса)

ACTIONS = {

    # сезоны

    "create_season": ("seasons", None),
    "update_season": ("seasons", "season_id"),
    "delete_season": ("seasons", "season_id"),

    # документы

    "create_document": ("documents", None),
    "update_document": ("documents", "document_id"),
    "delete_document": ("documents", "document_id"),

    # страницы

    "create_page": ("content", "season_id"),
    "update_page": ("content", "page_id"),
    "delete_page": ("content", "page_id"),

    # предметы

    "create_item": ("content", "page_id"),
    "update_item": ("content", "item_id"),
    "delete_item": ("content", "item_id"),

    # стоимость предметов

    "set_item_documents": ("content", "item_id")
}


# получение текстового поля формы
def field(form, key):

    values = form.getlist(key)

    # запрет отсутствующих, повторяющихся
    # и нестроковых значений

    if (
        len(values) != 1
        or not isinstance(values[0], str)
    ):

        raise HTTPException(
            status_code=422,
            detail=f"Проверьте поле {key}"
        )

    return values[0].strip()


# получение и проверка числового поля
def number(
    form,
    key,
    minimum=1,
    maximum=2**64 - 1
):

    value = field(form, key)

    # разрешены только целые положительные числа
    # и ноль, если он предусмотрен ограничениями

    if not re.fullmatch(r"[0-9]{1,20}", value):

        raise HTTPException(
            status_code=422,
            detail=f"Проверьте поле {key}"
        )

    result = int(value)

    # проверка допустимого диапазона

    if not minimum <= result <= maximum:

        raise HTTPException(
            status_code=422,
            detail=f"Проверьте поле {key}"
        )

    return result


# подготовка данных административной панели
async def get_admin_context(
    request: Request,
    tab: str,
    season_id: str
):

    # базовый контекст страницы

    context = {
        "tab": tab,
        **form_context(request)
    }

    # управление сезонами

    if tab == "seasons":

        context["seasons"] = await api_request(
            request,
            "seasons"
        )

    # управление документами

    elif tab == "documents":

        context["documents"] = await api_request(
            request,
            "documents"
        )

    # управление содержимым сезона

    elif tab == "content":

        context.update(
            await get_tracker_context(
                request,
                season_id
            )
        )

    # неизвестная вкладка

    else:

        raise HTTPException(
            status_code=404,
            detail="Вкладка не найдена"
        )

    return context


# подготовка стоимости предмета
async def cost_data(request: Request, form):

    # получение актуального справочника документов

    documents = await api_request(
        request,
        "documents"
    )

    # проверка наличия документов

    if (
        not isinstance(documents, list)
        or not documents
    ):

        raise HTTPException(
            status_code=409,
            detail="Проверьте справочник документов"
        )

    # ожидаемые поля стоимости

    expected = {
        f"qty_{doc['id']}"
        for doc in documents
    }

    # фактически полученные поля стоимости

    received = {
        key
        for key in form
        if key.startswith("qty_")
    }

    # защита от сохранения неполной формы
    # и устаревшего справочника документов

    if expected != received:

        raise HTTPException(
            status_code=409,
            detail="Обновите страницу и проверьте стоимость"
        )

    entries = []

    # обработка стоимости каждого документа

    for doc in documents:

        key = doc["id"]

        qty = number(
            form,
            f"qty_{key}",
            minimum=0,
            maximum=2_147_483_647
        )

        # нулевые значения не отправляем в API

        if qty:

            entries.append({
                "document_id": key,
                "quantity": qty
            })

    return {
        "documents": entries
    }


# обработка действий административной панели
@router.post("/{action}")
async def admin_action(
    request: Request,
    action: str
):

    # проверка разрешённого действия

    if action not in ACTIONS:

        raise HTTPException(
            status_code=404,
            detail="Действие не найдено"
        )

    # проверка действующего сеанса администратора

    save_in_place = (
        action == "set_item_documents"
        and request.headers.get("accept") == "application/json"
    )

    if not await get_current_admin(request):
        if save_in_place:
            raise HTTPException(401, "Сеанс истёк")


        return RedirectResponse(
            "/login",
            status_code=303
        )

    # получение настроек операции

    tab, id_field = ACTIONS[action]

    # получение данных HTML-формы

    form = await request.form()

    # получение идентификатора ресурса

    resource_id = (
        number(form, id_field)
        if id_field
        else None
    )

    # параметры возврата в административную панель

    query = {
        "tab": tab
    }

    # сохранение выбранного сезона

    if tab == "content":

        query["season_id"] = number(
            form,
            "season_id"
        )

    # удаление записей

    if action.startswith("delete_"):

        data = None

    # изменение стоимости предмета

    elif action == "set_item_documents":

        data = await cost_data(
            request,
            form
        )

    # создание и редактирование страниц

    elif action in {
        "create_page",
        "update_page"
    }:

        data = {
            "number": number(
                form,
                "number",
                minimum=1,
                maximum=2_147_483_647
            )
        }

    # создание и редактирование сезонов,
    # документов и предметов

    else:

        data = {
            "name": field(form, "name")
        }

    # выполнение операции через внутренний API

    await api_request(
        request,
        action,
        resource_id,
        data=data,
        token=get_auth_token(request)
    )

    # Подтверждение записи без перенаправления для редактора цен
    if save_in_place:
        return Response(status_code=204)

    # возврат на исходную вкладку
    # без повторной отправки формы при обновлении

    return RedirectResponse(
        "/admin?" + urlencode(query),
        status_code=303
    )