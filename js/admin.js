"use strict";


// Инициализация панели администратора

document.addEventListener("DOMContentLoaded", () => {

    const adminPage = document.querySelector(".admin-page");

    if (!adminPage) {
        return;
    }


    // Настройки хранения состояния

    const params = new URLSearchParams(window.location.search);

    const tab = params.get("tab") || "seasons";
    const seasonId = params.get("season_id") || "none";

    const storageKey = `tarkov.admin.${tab}.${seasonId}`;


    // Отслеживание изменённых форм

    const changedForms = new Set();

    let isSubmitting = false;


    // ==========================================
    // Сохранение состояния интерфейса
    // ==========================================

    function saveState() {

        const openedPages = Array.from(
            adminPage.querySelectorAll(".admin-page-card[open]")
        ).map(page => page.id);

        const tables = Array.from(
            adminPage.querySelectorAll(".table-wrapper")
        ).map(table => table.scrollLeft);

        const state = {
            openedPages: openedPages,
            scrollPosition: window.scrollY,
            tables: tables
        };

        try {

            sessionStorage.setItem(
                storageKey,
                JSON.stringify(state)
            );

        } catch {
            // Хранилище браузера недоступно.
            // Основная функциональность продолжает работать.
        }

    }


    // ==========================================
    // Восстановление состояния интерфейса
    // ==========================================

    function restoreState() {

        let state;

        try {

            const savedState = sessionStorage.getItem(storageKey);

            if (!savedState) {
                return;
            }

            state = JSON.parse(savedState);

        } catch {
            return;
        }

        if (!state || typeof state !== "object") {
            return;
        }


        // Восстановление раскрытых страниц

        if (Array.isArray(state.openedPages)) {

            adminPage.querySelectorAll(
                ".admin-page-card"
            ).forEach(page => {

                page.open = state.openedPages.includes(page.id);

            });

        }


        // Восстановление горизонтальной прокрутки таблиц

        if (Array.isArray(state.tables)) {

            adminPage.querySelectorAll(
                ".table-wrapper"
            ).forEach((table, index) => {

                const position = state.tables[index];

                if (Number.isFinite(position)) {
                    table.scrollLeft = position;
                }

            });

        }


        // Восстановление вертикальной прокрутки

        if (
            Number.isFinite(state.scrollPosition)
            && !window.location.hash
        ) {

            requestAnimationFrame(() => {

                window.scrollTo({
                    top: state.scrollPosition,
                    behavior: "instant"
                });

            });

        }

    }


    // ==========================================
    // Получение количества документов
    // ==========================================

    function getQuantity(input) {

        if (!input || input.value === "") {
            return 0;
        }

        const value = Number(input.value);

        if (
            !Number.isSafeInteger(value)
            || value < 0
            || value > 2147483647
        ) {
            return 0;
        }

        return value;

    }


    // ==========================================
    // Пересчёт стоимости страницы
    // ==========================================

    function calculatePage(page) {

        const table = page.querySelector(".item-cost-table");

        if (!table) {
            return;
        }

        const rows = table.querySelectorAll("tbody tr");

        const documentTotals = new Map();

        let pageTotal = 0;


        // Перебор предметов страницы

        rows.forEach(row => {

            const inputs = row.querySelectorAll(".cost-input");

            let itemTotal = 0;


            // Подсчёт стоимости предмета

            inputs.forEach(input => {

                const quantity = getQuantity(input);

                itemTotal += quantity;

                const currentTotal = documentTotals.get(
                    input.name
                ) || 0;

                documentTotals.set(
                    input.name,
                    currentTotal + quantity
                );

            });

            pageTotal += itemTotal;


            // Обновление суммы предмета

            const totalCell = row.querySelector(
                "td:nth-last-child(2)"
            );

            if (totalCell) {

                totalCell.textContent = itemTotal;

                totalCell.classList.toggle(
                    "text-warning",
                    itemTotal === 0
                );

                totalCell.classList.toggle(
                    "item-total",
                    itemTotal > 0
                );

            }

        });


        // Обновление итоговой строки страницы

        const footer = table.querySelector("tfoot tr");

        const firstRow = table.querySelector("tbody tr");

        if (footer && firstRow) {

            const inputs = firstRow.querySelectorAll(".cost-input");

            inputs.forEach((input, index) => {

                const cell = footer.cells[index + 1];

                if (cell) {

                    cell.textContent = documentTotals.get(
                        input.name
                    ) || 0;

                }

            });


            // Общая стоимость страницы

            const totalCell = footer.querySelector(
                "td:nth-last-child(2)"
            );

            if (totalCell) {
                totalCell.textContent = pageTotal;
            }

        }


        // Обновление счётчика в заголовке страницы

        const pageCounter = page.querySelector(
            ".admin-page-info .status-info"
        );

        if (pageCounter) {
            pageCounter.textContent = `Документов: ${pageTotal}`;
        }

    }


    // ==========================================
    // Пересчёт стоимости сезона
    // ==========================================

    function calculateSeason() {

        const summary = adminPage.querySelector(".season-summary");

        if (!summary) {
            return;
        }

        const pages = adminPage.querySelectorAll(
            ".admin-page-card"
        );

        const summaryRows = summary.querySelectorAll(
            "tbody tr"
        );

        const footer = summary.querySelector("tfoot tr");

        const documentTotals = Array(
            summaryRows.length
        ).fill(0);

        let seasonTotal = 0;
        let itemsWithoutCost = 0;


        // Перебор страниц сезона

        pages.forEach((page, pageIndex) => {

            const rows = page.querySelectorAll(
                ".item-cost-table tbody tr"
            );

            const pageTotals = Array(
                summaryRows.length
            ).fill(0);

            let pageTotal = 0;


            // Перебор предметов

            rows.forEach(row => {

                const inputs = row.querySelectorAll(
                    ".cost-input"
                );

                let itemTotal = 0;

                inputs.forEach((input, documentIndex) => {

                    if (documentIndex >= pageTotals.length) {
                        return;
                    }

                    const quantity = getQuantity(input);

                    pageTotals[documentIndex] += quantity;
                    documentTotals[documentIndex] += quantity;

                    itemTotal += quantity;
                    pageTotal += quantity;

                });

                if (itemTotal === 0) {
                    itemsWithoutCost++;
                }

            });

            seasonTotal += pageTotal;


            // Обновление сводной таблицы

            summaryRows.forEach((row, documentIndex) => {

                const cell = row.cells[pageIndex + 1];

                if (cell) {
                    cell.textContent = pageTotals[documentIndex];
                }

            });


            // Итоговая стоимость страницы

            if (footer) {

                const cell = footer.cells[pageIndex + 1];

                if (cell) {
                    cell.textContent = pageTotal;
                }

            }

        });


        // Общая стоимость каждого документа

        summaryRows.forEach((row, index) => {

            const cell = row.lastElementChild;

            if (cell) {
                cell.textContent = documentTotals[index];
            }

        });


        // Общая стоимость сезона

        if (footer && footer.lastElementChild) {
            footer.lastElementChild.textContent = seasonTotal;
        }


        // Обновление карточек статистики

        const statistics = adminPage.querySelectorAll(
            ".admin-statistic strong"
        );

        if (statistics.length >= 4) {

            statistics[2].textContent = seasonTotal;
            statistics[3].textContent = itemsWithoutCost;

            statistics[3].classList.toggle(
                "text-warning",
                itemsWithoutCost > 0
            );

            statistics[3].classList.toggle(
                "text-success",
                itemsWithoutCost === 0
            );

        }

    }


    // ==========================================
    // Проверка изменений формы
    // ==========================================

    function isFormChanged(form) {

        return Array.from(form.elements).some(element => {

            if (
                !(element instanceof HTMLInputElement)
                || element.type === "hidden"
            ) {
                return false;
            }

            return element.value !== element.defaultValue;

        });

    }


    // ==========================================
    // Отображение несохранённых изменений
    // ==========================================

    function updateFormState(form) {

        if (!form || form.method.toLowerCase() !== "post") {
            return;
        }

        const changed = isFormChanged(form);

        if (changed) {
            changedForms.add(form);
        } else {
            changedForms.delete(form);
        }


        // Подсветка строки с изменениями

        const row = form.closest("tr");

        if (row) {

            const rowChanged = Array.from(changedForms).some(
                changedForm => changedForm.closest("tr") === row
            );

            row.classList.toggle(
                "row-modified",
                rowChanged
            );

        }


        // Подсветка изменённых полей

        Array.from(form.elements).forEach(element => {

            if (
                element instanceof HTMLInputElement
                && element.type !== "hidden"
            ) {

                element.classList.toggle(
                    "input-modified",
                    element.value !== element.defaultValue
                );

            }

        });

    }


    // ==========================================
    // Обработка изменения полей
    // ==========================================

    adminPage.addEventListener("input", event => {

        const input = event.target;

        if (!(input instanceof HTMLInputElement)) {
            return;
        }

        updateFormState(input.form);


        // Пересчёт стоимости документов

        if (input.classList.contains("cost-input")) {

            const page = input.closest(".admin-page-card");

            if (page) {
                calculatePage(page);
                calculateSeason();
            }

        }

    });


    // ==========================================
    // Выделение количества при выборе поля
    // ==========================================

    adminPage.addEventListener("focusin", event => {

        const input = event.target;

        if (
            !(input instanceof HTMLInputElement)
            || !input.classList.contains("cost-input")
        ) {
            return;
        }

        requestAnimationFrame(() => {

            if (document.activeElement === input) {
                input.select();
            }

        });

    });


    // Сохраняем стоимость без перезагрузки и без потери соседних строк.
    const costSelector = 'form[action="/admin/set_item_documents"]';
    let saving = false;

    function updateSaveButton(page) {
        const button = page.querySelector(".save-costs");
        if (!button) return;
        const count = Array.from(page.querySelectorAll(costSelector))
            .filter(isFormChanged).length;
        button.textContent = count ? `Сохранить все цены (${count})` : "Сохранить все цены";
        button.disabled = saving || count === 0;
    }

    async function saveCosts(page, forms) {
        if (saving || isSubmitting || !forms.length) return;
        const status = page.querySelector(".cost-status");
        for (const form of forms) {
            if (!form.reportValidity()) return;
        }

        // Другие страницы остаются доступными для редактирования.
        saving = true;
        const controls = forms.flatMap(form => Array.from(form.elements))
            .filter(el => el.matches(".cost-input, button") && !el.disabled);
        const jobs = forms.map(form => [form, new URLSearchParams(new FormData(form))]);
        controls.forEach(el => { el.disabled = true; });
        pagesWithCosts.forEach(updateSaveButton);
        status.classList.remove("text-danger");
        let done = 0;
        try {
            for (const [form, body] of jobs) {
                status.textContent = `Сохранение… ${done} из ${jobs.length}`;
                const row = form.closest("tr");
                const response = await fetch(form.action, {
                    method: "POST",
                    body,
                    headers: { Accept: "application/json" },
                    redirect: "manual"
                });

                if (response.status !== 204) {
                    if (response.status === 401 || response.type === "opaqueredirect") {
                        throw new Error("Сеанс истёк. Скопируйте несохранённые значения перед повторным входом.");
                    }
                    if (response.status === 403) {
                        throw new Error("Запрос отклонён. Перед обновлением страницы скопируйте несохранённые значения.");
                    }
                    if (response.status === 409 || response.status === 422) {
                        throw new Error("Проверьте значения и актуальность списка документов.");
                    }
                    throw new Error("Сервер не подтвердил запись. Повторите сохранение.");
                }

                // Только подтверждённая строка становится исходной для следующих правок.
                for (const input of row.querySelectorAll(".cost-input")) {
                    input.defaultValue = body.get(input.name);
                }
                updateFormState(form);
                const hasCost = Array.from(row.querySelectorAll(".cost-input"))
                    .some(input => Number(input.defaultValue) > 0);
                row.querySelector(".cost-delete").hidden = hasCost;
                row.querySelector(".cost-hint").hidden = !hasCost;
                done++;
            }
            status.textContent = `Сохранено строк: ${done}.`;
        } catch (error) {
            const row = jobs[done][0].closest("tr");
            const name = row.querySelector(".item-name").textContent.trim();
            const reason = error instanceof TypeError ? "Проверьте соединение и повторите сохранение." : error.message;
            status.classList.add("text-danger");
            status.textContent = `Сохранено ${done} из ${jobs.length}. «${name}». ${reason}`;
        } finally {
            saving = false;
            controls.forEach(el => { el.disabled = false; });
            pagesWithCosts.forEach(updateSaveButton);
        }
    }

    const pagesWithCosts = Array.from(adminPage.querySelectorAll(".admin-page-card"))
        .filter(page => page.querySelector(costSelector));

    for (const page of pagesWithCosts) {
        const button = page.querySelector(".save-costs");
        button.hidden = false;
        updateSaveButton(page);
        button.addEventListener("click", () => {
            const forms = Array.from(page.querySelectorAll(costSelector));
            saveCosts(page, forms.filter(isFormChanged));
        });
        page.addEventListener("input", event => {
            if (event.target.matches(".cost-input")) {
                if (!saving) page.querySelector(".cost-status").textContent = "";
                updateSaveButton(page);
            }
        });
    }


    // ==========================================
    // Подготовка к отправке формы
    // ==========================================

    document.addEventListener("submit", event => {

        const form = event.target;

        if (
            !(form instanceof HTMLFormElement)
            || event.defaultPrevented
        ) {
            return;
        }


        // Предотвращение повторной отправки

        if (isSubmitting || saving) {
            event.preventDefault();
            return;
        }


        if (form.matches(costSelector)) {
            event.preventDefault();
            saveCosts(form.closest(".admin-page-card"), [form]);
            return;
        }

        // Проверка других несохранённых форм

        const hasOtherChanges = Array.from(changedForms).some(
            changedForm => changedForm !== form
        );

        if (hasOtherChanges) {

            const confirmed = window.confirm(
                "На странице есть другие несохранённые изменения. "
                + "После отправки формы они будут потеряны. "
                + "Продолжить?"
            );

            if (!confirmed) {
                event.preventDefault();
                return;
            }

        }


        // Сохранение состояния интерфейса

        saveState();

        isSubmitting = true;

        form.setAttribute("aria-busy", "true");


        // Блокировка кнопки отправки

        if (event.submitter instanceof HTMLButtonElement) {

            event.submitter.disabled = true;
            event.submitter.classList.add("is-submitting");

        }

    });


    // ==========================================
    // Предупреждение при закрытии страницы
    // ==========================================

    window.addEventListener("beforeunload", event => {

        if (changedForms.size === 0 || isSubmitting) {
            return;
        }

        event.preventDefault();

        event.returnValue = "";

    });


    // ==========================================
    // Сохранение состояния при уходе со страницы
    // ==========================================

    window.addEventListener("pagehide", saveState);


    // ==========================================
    // Восстановление после возврата назад
    // ==========================================

    window.addEventListener("pageshow", event => {

        if (!event.persisted) {
            return;
        }

        isSubmitting = false;

        document.querySelectorAll(
            "button.is-submitting"
        ).forEach(button => {

            button.disabled = false;
            button.classList.remove("is-submitting");

        });

        document.querySelectorAll(
            'form[aria-busy="true"]'
        ).forEach(form => {

            form.removeAttribute("aria-busy");

        });

    });


    // ==========================================
    // Начальная загрузка
    // ==========================================

    restoreState();

});