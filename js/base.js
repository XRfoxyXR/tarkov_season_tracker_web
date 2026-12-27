(() => {

    "use strict";


    // Ключ хранения темы оформления

    const key = "tarkov.theme";


    // Корневой элемент страницы

    const root = document.documentElement;


    // Кнопка переключения темы

    let button;


    // Применение темы оформления

    function applyTheme(value) {

        const light = value === "light";

        root.dataset.theme = light
            ? "light"
            : "dark";


        // Обновление подсказки кнопки

        if (button) {

            const label = light
                ? "Включить тёмную тему"
                : "Включить светлую тему";

            button.title = label;

            button.setAttribute(
                "aria-label",
                label
            );
        }
    }


    // Загрузка сохранённой темы
    // до отображения содержимого страницы

    try {

        applyTheme(
            localStorage.getItem(key)
        );

    } catch {

        // Тёмная тема по умолчанию

        applyTheme("dark");

    }


    // Инициализация элементов интерфейса

    document.addEventListener("DOMContentLoaded", () => {

        button = document.getElementById(
            "theme-toggle"
        );

        if (!button) {
            return;
        }


        // Установка первоначального состояния кнопки

        applyTheme(root.dataset.theme);

        button.hidden = false;


        // Обработка переключения темы

        button.addEventListener("click", () => {

            applyTheme(
                root.dataset.theme === "dark"
                    ? "light"
                    : "dark"
            );


            // Сохранение выбранной темы

            try {

                localStorage.setItem(
                    key,
                    root.dataset.theme
                );

            } catch {

                // Хранилище недоступно.
                // Тема сохранится до перезагрузки страницы.

            }

        });

    });


    // Синхронизация темы между вкладками

    window.addEventListener("storage", event => {

        if (
            event.key === key
            || event.key === null
        ) {

            applyTheme(event.newValue);

        }

    });

})();