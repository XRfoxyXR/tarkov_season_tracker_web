"use strict";


// Инициализация трекера

document.addEventListener("DOMContentLoaded", () => {

    const tracker = document.getElementById("tracker");

    if (!tracker) {
        return;
    }


    // ==========================================
    // Настройки трекера
    // ==========================================

    const STORAGE_PREFIX = "tarkov.tracker";
    const SEASON_KEY = `${STORAGE_PREFIX}.season`;

    const MAX_QUANTITY = 2147483647;
    const FAST_STEP = 5;

    const seasonId = tracker.dataset.seasonId;

    const seasonSelect = document.getElementById("season-select");
    const seasonForm = document.getElementById("season-form");
    const seasonSubmit = document.getElementById("season-submit");

    const storageWarning = document.getElementById("storage-warning");


    // ==========================================
    // Предупреждение об ошибке хранилища
    // ==========================================

    function showStorageWarning() {

        if (storageWarning) {
            storageWarning.hidden = false;
        }

    }


    // ==========================================
    // Работа с локальным хранилищем
    // ==========================================

    function getStorage(key) {

        try {

            return localStorage.getItem(key);

        } catch {

            showStorageWarning();

            return null;

        }

    }


    function setStorage(key, value) {

        try {

            localStorage.setItem(key, String(value));

            return true;

        } catch {

            showStorageWarning();

            return false;

        }

    }


    function removeStorage(key) {

        try {

            localStorage.removeItem(key);

            return true;

        } catch {

            showStorageWarning();

            return false;

        }

    }


    // ==========================================
    // Выбор сезона
    // ==========================================

    if (seasonSelect && seasonForm) {

        // Автоматическое открытие выбранного сезона

        seasonSelect.addEventListener("change", () => {

            if (seasonSelect.value) {
                seasonForm.requestSubmit();
            }

        });


        // При работающем JavaScript кнопка не требуется

        if (seasonSubmit) {
            seasonSubmit.hidden = true;
        }


        // Запоминание текущего сезона

        if (seasonId) {

            setStorage(SEASON_KEY, seasonId);

        } else {

            const savedSeason = getStorage(SEASON_KEY);


            // Проверка существования сохранённого сезона

            const seasonExists = Array.from(
                seasonSelect.options
            ).some(option => {

                return option.value === savedSeason;

            });


            // Открытие последнего выбранного сезона

            if (savedSeason && seasonExists) {

                const url = new URL(window.location.href);

                url.searchParams.set(
                    "season_id",
                    savedSeason
                );

                window.location.replace(url.href);

                return;

            }


            // Удаление ссылки на отсутствующий сезон

            if (savedSeason && !seasonExists) {
                removeStorage(SEASON_KEY);
            }

        }

    }


    // Если сезон не выбран, дальнейшая инициализация не нужна

    if (!seasonId) {
        return;
    }


    // ==========================================
    // Ключи хранения прогресса сезона
    // ==========================================

    const seasonPrefix = `${STORAGE_PREFIX}.${seasonId}`;

    const stashPrefix = `${seasonPrefix}.stash.`;
    const itemPrefix = `${seasonPrefix}.item.`;
    const pagesKey = `${seasonPrefix}.openedPages`;


    // ==========================================
    // Элементы интерфейса
    // ==========================================

    const documentRows = Array.from(
        tracker.querySelectorAll(".document-row")
    );

    const itemRows = Array.from(
        tracker.querySelectorAll(".tracker-item")
    );

    const pages = Array.from(
        tracker.querySelectorAll(".tracker-page-card")
    );


    // Общая статистика

    const totalRequired = document.getElementById("total-required");
    const totalSpent = document.getElementById("total-spent");
    const totalStash = document.getElementById("total-stash");
    const totalRemaining = document.getElementById("total-remaining");


    // Общий прогресс

    const seasonProgress = document.getElementById("season-progress");
    const seasonPercent = document.getElementById("season-percent");

    const seasonDocuments = document.getElementById("season-documents");
    const seasonItems = document.getElementById("season-items");
    const seasonPages = document.getElementById("season-pages");


    // Управление страницами

    const expandPages = document.getElementById("expand-pages");
    const collapsePages = document.getElementById("collapse-pages");


    // Управление прогрессом

    const resetStash = document.getElementById("reset-stash");
    const resetItems = document.getElementById("reset-items");
    const resetProgress = document.getElementById("reset-progress");


    // ==========================================
    // Данные трекера
    // ==========================================

    const documents = new Map();
    const items = new Map();


    // ==========================================
    // Проверка количества документов
    // ==========================================

    function normalizeQuantity(value) {

        const quantity = Number(value);

        if (!Number.isFinite(quantity)) {
            return 0;
        }

        return Math.min(
            MAX_QUANTITY,
            Math.max(0, Math.trunc(quantity))
        );

    }


    // ==========================================
    // Вычисление процента выполнения
    // ==========================================

    function calculatePercent(current, required) {

        if (required <= 0) {
            return 0;
        }

        if (current >= required) {
            return 100;
        }

        return Math.min(
            99,
            Math.round((current / required) * 100)
        );

    }


    // ==========================================
    // Обновление полосы прогресса
    // ==========================================

    function updateProgress(progress, percent) {

        if (!progress) {
            return;
        }

        progress.value = percent;

        progress.classList.toggle(
            "completed",
            percent === 100
        );

    }


    // ==========================================
    // Загрузка документов
    // ==========================================

    documentRows.forEach(row => {

        const id = row.dataset.documentId;
        const required = Number(row.dataset.required);

        const input = row.querySelector(".counter-input");
        const minus = row.querySelector(".counter-minus");
        const plus = row.querySelector(".counter-plus");

        const storageKey = `${stashPrefix}${id}`;

        const quantity = normalizeQuantity(
            getStorage(storageKey)
        );

        documents.set(id, {

            id: id,
            required: required,
            stash: quantity,
            spent: 0,

            storageKey: storageKey,

            row: row,
            input: input,
            minus: minus,
            plus: plus,

            spentElement: row.querySelector(".document-spent"),

            remainingElement: row.querySelector(
                ".document-remaining"
            ),

            progress: row.querySelector("progress"),

            percent: row.querySelector(".document-percent")

        });


        // Активация элементов управления

        input.disabled = false;
        input.value = quantity;

        minus.disabled = quantity <= 0;
        plus.disabled = quantity >= MAX_QUANTITY;

    });


    // ==========================================
    // Загрузка предметов
    // ==========================================

    itemRows.forEach(row => {

        const id = row.dataset.itemId;

        const checkbox = row.querySelector(".item-checkbox");

        const storageKey = `${itemPrefix}${id}`;

        const purchased = getStorage(storageKey) === "1";


        // Получение стоимости предмета

        const costs = Array.from(
            row.querySelectorAll(".item-document")
        ).map(element => {

            return {

                documentId: element.dataset.documentId,

                quantity: normalizeQuantity(
                    element.dataset.quantity
                )

            };

        });


        items.set(id, {

            id: id,
            row: row,
            checkbox: checkbox,
            purchased: purchased,
            costs: costs,
            storageKey: storageKey

        });


        // Активация флажка предмета

        checkbox.disabled = false;
        checkbox.checked = purchased;

    });


    // ==========================================
    // Изменение количества документов в схроне
    // ==========================================

    function setStash(documentData, value) {

        const quantity = normalizeQuantity(value);

        documentData.stash = quantity;
        documentData.input.value = quantity;


        // Нулевые значения хранить не требуется

        if (quantity === 0) {

            removeStorage(documentData.storageKey);

        } else {

            setStorage(
                documentData.storageKey,
                quantity
            );

        }

        updateTracker();

    }


    // ==========================================
    // Изменение статуса предмета
    // ==========================================

    function setPurchased(item, purchased) {

        item.purchased = purchased;
        item.checkbox.checked = purchased;


        // Храним только приобретённые предметы

        if (purchased) {

            setStorage(item.storageKey, "1");

        } else {

            removeStorage(item.storageKey);

        }

    }


    // ==========================================
    // Подсчёт потраченных документов
    // ==========================================

    function calculateSpent() {

        // Обнуление предыдущих значений

        documents.forEach(documentData => {

            documentData.spent = 0;

        });


        // Подсчёт стоимости приобретённых предметов

        items.forEach(item => {

            item.row.classList.toggle(
                "purchased",
                item.purchased
            );

            if (!item.purchased) {
                return;
            }

            item.costs.forEach(cost => {

                const documentData = documents.get(
                    cost.documentId
                );

                if (documentData) {

                    documentData.spent += cost.quantity;

                }

            });

        });

    }


    // ==========================================
    // Обновление статистики документов
    // ==========================================

    function updateDocuments() {

        let requiredTotal = 0;
        let spentTotal = 0;
        let stashTotal = 0;
        let remainingTotal = 0;


        documents.forEach(documentData => {

            const required = documentData.required;
            const spent = documentData.spent;
            const stash = documentData.stash;


            // Остаток рассчитывается отдельно
            // для каждого типа документа

            const remaining = Math.max(
                0,
                required - spent - stash
            );


            // Излишки не увеличивают общий прогресс

            const collected = Math.min(
                required,
                spent + stash
            );


            // Процент выполнения

            const percent = calculatePercent(
                collected,
                required
            );


            // Обновление значений в таблице

            documentData.spentElement.textContent = spent;

            documentData.remainingElement.textContent = remaining;

            documentData.percent.textContent = `${percent}%`;


            // Обновление полосы прогресса

            updateProgress(
                documentData.progress,
                percent
            );


            // Проверка завершённости документа

            const completed = (
                required > 0
                && remaining === 0
            );

            documentData.row.classList.toggle(
                "completed",
                completed
            );

            documentData.remainingElement.classList.toggle(
                "text-warning",
                remaining > 0
            );

            documentData.remainingElement.classList.toggle(
                "text-success",
                completed
            );


            // Управление доступностью кнопок

            documentData.minus.disabled = stash <= 0;

            documentData.plus.disabled = (
                stash >= MAX_QUANTITY
            );


            // Общая статистика

            requiredTotal += required;
            spentTotal += spent;
            stashTotal += stash;
            remainingTotal += remaining;

        });


        // Обновление карточек статистики

        totalRequired.textContent = requiredTotal;
        totalSpent.textContent = spentTotal;
        totalStash.textContent = stashTotal;
        totalRemaining.textContent = remainingTotal;


        // Цвет общего остатка

        totalRemaining.classList.toggle(
            "text-warning",
            remainingTotal > 0
        );

        totalRemaining.classList.toggle(
            "text-success",
            requiredTotal > 0 && remainingTotal === 0
        );


        // Общий прогресс сезона

        const collectedTotal = requiredTotal - remainingTotal;

        const percent = calculatePercent(
            collectedTotal,
            requiredTotal
        );

        seasonDocuments.textContent = (
            `${collectedTotal} / ${requiredTotal}`
        );

        seasonPercent.textContent = `${percent}%`;

        updateProgress(
            seasonProgress,
            percent
        );

        seasonPercent.classList.toggle(
            "text-success",
            percent === 100
        );

        seasonPercent.classList.toggle(
            "text-accent",
            percent !== 100
        );

    }


    // ==========================================
    // Обновление прогресса страниц
    // ==========================================

    function updatePages() {

        let purchasedItems = 0;
        let completedPages = 0;


        pages.forEach(page => {

            const pageItems = Array.from(
                page.querySelectorAll(".tracker-item")
            );

            const checkbox = page.querySelector(
                ".page-checkbox"
            );

            const counter = page.querySelector(
                ".page-item-count"
            );

            const progress = page.querySelector(
                ".page-progress"
            );

            const progressLabel = page.querySelector(
                ".page-progress-label"
            );


            // Подсчёт приобретённых предметов

            let purchased = 0;

            pageItems.forEach(row => {

                const item = items.get(row.dataset.itemId);

                if (item && item.purchased) {
                    purchased++;
                }

            });


            const total = pageItems.length;

            const completed = (
                total > 0
                && purchased === total
            );

            const percent = calculatePercent(
                purchased,
                total
            );


            // Обновление счётчика предметов

            if (counter) {

                counter.textContent = `${purchased} / ${total}`;

                counter.classList.toggle(
                    "status-success",
                    completed
                );

                counter.classList.toggle(
                    "status-neutral",
                    !completed
                );

            }


            // Обновление общего флажка страницы

            if (checkbox) {

                checkbox.disabled = total === 0;

                checkbox.checked = completed;

                checkbox.indeterminate = (
                    purchased > 0
                    && purchased < total
                );

            }


            // Обновление прогресса страницы

            if (progressLabel) {
                progressLabel.textContent = `${percent}%`;
            }

            updateProgress(
                progress,
                percent
            );


            // Выделение завершённой страницы

            page.classList.toggle(
                "completed",
                completed
            );


            // Общая статистика

            purchasedItems += purchased;

            if (completed) {
                completedPages++;
            }

        });


        seasonItems.textContent = (
            `${purchasedItems} / ${items.size}`
        );

        seasonPages.textContent = (
            `${completedPages} / ${pages.length}`
        );

    }


    // ==========================================
    // Обновление всего трекера
    // ==========================================

    function updateTracker() {

        calculateSpent();
        updateDocuments();
        updatePages();

    }


    // ==========================================
    // Обработка кнопок количества документов
    // ==========================================

    documents.forEach(documentData => {

        const input = documentData.input;


        // Увеличение количества

        documentData.plus.addEventListener("click", event => {

            const step = event.shiftKey ? FAST_STEP : 1;

            setStash(
                documentData,
                documentData.stash + step
            );

        });


        // Уменьшение количества

        documentData.minus.addEventListener("click", event => {

            const step = event.shiftKey ? FAST_STEP : 1;

            setStash(
                documentData,
                documentData.stash - step
            );

        });


        // Выделение значения при выборе поля

        input.addEventListener("focus", () => {

            requestAnimationFrame(() => {

                if (document.activeElement === input) {
                    input.select();
                }

            });

        });


        // Ручное изменение количества

        input.addEventListener("input", () => {

            if (input.value === "" || !input.validity.valid) {
                return;
            }

            const quantity = normalizeQuantity(input.value);

            documentData.stash = quantity;

            if (quantity === 0) {

                removeStorage(documentData.storageKey);

            } else {

                setStorage(
                    documentData.storageKey,
                    quantity
                );

            }

            updateTracker();

        });


        // Проверка значения после завершения ввода

        input.addEventListener("blur", () => {

            if (input.validity.badInput) {

                input.value = documentData.stash;

                return;

            }

            setStash(
                documentData,
                input.value
            );

        });


        // Завершение ввода клавишей Enter

        input.addEventListener("keydown", event => {

            if (event.key === "Enter") {

                event.preventDefault();

                input.blur();

            }

        });

    });


    // ==========================================
    // Обработка приобретения предметов
    // ==========================================

    items.forEach(item => {

        item.checkbox.addEventListener("change", () => {

            setPurchased(
                item,
                item.checkbox.checked
            );

            updateTracker();

        });

    });


    // ==========================================
    // Отметка всех предметов страницы
    // ==========================================

    pages.forEach(page => {

        const checkbox = page.querySelector(".page-checkbox");

        if (!checkbox) {
            return;
        }

        checkbox.addEventListener("change", () => {

            const purchased = checkbox.checked;

            page.querySelectorAll(
                ".tracker-item"
            ).forEach(row => {

                const item = items.get(row.dataset.itemId);

                if (item) {

                    setPurchased(
                        item,
                        purchased
                    );

                }

            });

            updateTracker();

        });

    });


    // ==========================================
    // Сохранение раскрытых страниц
    // ==========================================

    function saveOpenedPages() {

        const openedPages = pages
            .filter(page => page.open)
            .map(page => page.dataset.pageId);

        try {

            sessionStorage.setItem(
                pagesKey,
                JSON.stringify(openedPages)
            );

        } catch {
            // Состояние раскрытых страниц необязательно
        }

    }


    // ==========================================
    // Восстановление раскрытых страниц
    // ==========================================

    function restoreOpenedPages() {

        try {

            const savedPages = sessionStorage.getItem(pagesKey);

            if (!savedPages) {
                return;
            }

            const openedPages = JSON.parse(savedPages);

            if (!Array.isArray(openedPages)) {
                return;
            }

            pages.forEach(page => {

                page.open = openedPages.includes(
                    page.dataset.pageId
                );

            });

        } catch {
            // Игнорируем повреждённые данные интерфейса
        }

    }


    restoreOpenedPages();


    // Отслеживание раскрытия страниц

    pages.forEach(page => {

        page.addEventListener("toggle", saveOpenedPages);

    });


    // ==========================================
    // Развернуть все страницы
    // ==========================================

    if (expandPages && pages.length > 0) {

        expandPages.hidden = false;

        expandPages.addEventListener("click", () => {

            pages.forEach(page => {
                page.open = true;
            });

            saveOpenedPages();

        });

    }


    // ==========================================
    // Свернуть все страницы
    // ==========================================

    if (collapsePages && pages.length > 0) {

        collapsePages.hidden = false;

        collapsePages.addEventListener("click", () => {

            pages.forEach(page => {
                page.open = false;
            });

            saveOpenedPages();

        });

    }


    // ==========================================
    // Очистка схрона
    // ==========================================

    function clearStash() {

        documents.forEach(documentData => {

            documentData.stash = 0;
            documentData.input.value = 0;

            removeStorage(documentData.storageKey);

        });

    }


    // ==========================================
    // Снятие отметок приобретённых предметов
    // ==========================================

    function clearItems() {

        items.forEach(item => {

            item.purchased = false;
            item.checkbox.checked = false;

            removeStorage(item.storageKey);

        });

    }


    // ==========================================
    // Кнопка очистки схрона
    // ==========================================

    if (resetStash) {

        resetStash.disabled = documents.size === 0;

        resetStash.addEventListener("click", () => {

            const confirmed = window.confirm(
                "Очистить количество документов в схроне?\n\n"
                + "Отметки приобретённых предметов сохранятся."
            );

            if (!confirmed) {
                return;
            }

            clearStash();
            updateTracker();

        });

    }


    // ==========================================
    // Кнопка сброса приобретённых предметов
    // ==========================================

    if (resetItems) {

        resetItems.disabled = items.size === 0;

        resetItems.addEventListener("click", () => {

            const confirmed = window.confirm(
                "Снять все отметки приобретённых предметов?\n\n"
                + "Количество документов в схроне сохранится."
            );

            if (!confirmed) {
                return;
            }

            clearItems();
            updateTracker();

        });

    }


    // ==========================================
    // Полный сброс прогресса текущего сезона
    // ==========================================

    if (resetProgress) {

        resetProgress.disabled = (
            documents.size === 0
            && items.size === 0
        );

        resetProgress.addEventListener("click", () => {

            const confirmed = window.confirm(
                "Сбросить весь прогресс текущего сезона?\n\n"
                + "Будут удалены данные схрона и отметки "
                + "приобретённых предметов.\n\n"
                + "Восстановить прогресс будет невозможно."
            );

            if (!confirmed) {
                return;
            }

            clearStash();
            clearItems();

            updateTracker();

        });

    }


    // ==========================================
    // Повторная загрузка локального прогресса
    // ==========================================

    function reloadProgress() {

        documents.forEach(documentData => {

            const quantity = normalizeQuantity(
                getStorage(documentData.storageKey)
            );

            documentData.stash = quantity;
            documentData.input.value = quantity;

        });

        items.forEach(item => {

            const purchased = (
                getStorage(item.storageKey) === "1"
            );

            item.purchased = purchased;
            item.checkbox.checked = purchased;

        });

        updateTracker();

    }


    // ==========================================
    // Синхронизация между вкладками браузера
    // ==========================================

    window.addEventListener("storage", event => {

        if (event.storageArea !== window.localStorage) {
            return;
        }


        // Полная очистка локального хранилища

        if (event.key === null) {

            reloadProgress();

            return;

        }


        // Изменение количества документов

        if (event.key.startsWith(stashPrefix)) {

            const id = event.key.slice(stashPrefix.length);

            const documentData = documents.get(id);

            if (!documentData) {
                return;
            }

            const quantity = normalizeQuantity(
                getStorage(documentData.storageKey)
            );

            documentData.stash = quantity;
            documentData.input.value = quantity;

            updateTracker();

            return;

        }


        // Изменение статуса предмета

        if (event.key.startsWith(itemPrefix)) {

            const id = event.key.slice(itemPrefix.length);

            const item = items.get(id);

            if (!item) {
                return;
            }

            const purchased = (
                getStorage(item.storageKey) === "1"
            );

            item.purchased = purchased;
            item.checkbox.checked = purchased;

            updateTracker();

        }

    });


    // ==========================================
    // Возврат на страницу через историю браузера
    // ==========================================

    window.addEventListener("pageshow", event => {

        if (event.persisted) {
            reloadProgress();
        }

    });


    // ==========================================
    // Первоначальный расчёт прогресса
    // ==========================================

    updateTracker();

});