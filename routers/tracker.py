import re

from fastapi import HTTPException, Request

from services.api import api_request


# проверка идентификатора сезона
def parse_season_id(value: str) -> int | None:

    # сезон не выбран

    if value == "":
        return None

    # проверка формата и диапазона BIGINT UNSIGNED

    if (
        not re.fullmatch(r"[1-9][0-9]{0,19}", value)
        or int(value) >= 2**64
    ):

        raise HTTPException(
            status_code=422,
            detail="Некорректный идентификатор сезона"
        )

    return int(value)


# проверка структуры данных сезона
def valid_season(season) -> bool:

    return (
        isinstance(season, dict)
        and type(season.get("id")) is int
        and 0 < season["id"] < 2**64
        and isinstance(season.get("name"), str)
    )


# подготовка данных пользовательского трекера
async def get_tracker_context(
    request: Request,
    season_id: str = ""
) -> dict:

    # проверка идентификатора выбранного сезона

    selected_id = parse_season_id(season_id)

    # получение списка доступных сезонов

    seasons = await api_request(
        request,
        "seasons"
    )

    # проверка структуры ответа API

    if (
        not isinstance(seasons, list)
        or not all(
            valid_season(season)
            for season in seasons
        )
    ):

        raise HTTPException(
            status_code=502,
            detail="Некорректный список сезонов"
        )

    # формирование базового контекста страницы

    context = {
        "seasons": seasons,
        "season_id": selected_id,
        "tracker": None
    }

    # возврат списка сезонов,
    # если пользователь ещё не выбрал сезон

    if selected_id is None:
        return context

    # проверка существования выбранного сезона

    if not any(
        season["id"] == selected_id
        for season in seasons
    ):

        raise HTTPException(
            status_code=404,
            detail="Сезон не найден"
        )

    # получение всех данных выбранного сезона

    tracker = await api_request(
        request,
        "tracker",
        selected_id
    )

    # проверка основной структуры ответа API
    # и соответствия выбранному сезону

    if (
        not isinstance(tracker, dict)
        or not valid_season(tracker.get("season"))
        or tracker["season"]["id"] != selected_id
        or not isinstance(tracker.get("documents"), list)
        or not isinstance(tracker.get("pages"), list)
        or not isinstance(tracker.get("summary"), dict)
    ):

        raise HTTPException(
            status_code=502,
            detail="Некорректные данные сезона"
        )

    # добавление данных трекера в контекст страницы

    context["tracker"] = tracker

    return context