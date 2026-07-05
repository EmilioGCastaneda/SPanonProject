(function () {
    const STORAGE_KEY = "foodTracker.days";
    const GOAL_KEY = "foodTracker.goal";
    const API_KEY_STORAGE = "foodTracker.apiKey";
    const DEFAULT_GOAL = 2000;
    const DEFAULT_API_KEY = "DEMO_KEY";
    const MEALS = ["breakfast", "lunch", "dinner"];
    const GRAMS_PER_UNIT = { g: 1, kg: 1000, oz: 28.3495, lb: 453.592 };

    const dateInput = document.getElementById("dateInput");
    const goalInput = document.getElementById("goalInput");
    const apiKeyInput = document.getElementById("apiKeyInput");
    const totalConsumedEl = document.getElementById("totalConsumed");
    const totalGoalEl = document.getElementById("totalGoal");
    const totalRemainingEl = document.getElementById("totalRemaining");
    const remainingLabelEl = document.getElementById("remainingLabel");
    const progressFillEl = document.getElementById("progressFill");
    const historyBodyEl = document.getElementById("historyBody");
    const historyEmptyEl = document.getElementById("historyEmpty");

    let historyPeriod = "day";

    function loadDays() {
        try {
            return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
        } catch (e) {
            return {};
        }
    }

    function saveDays(days) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(days));
    }

    function loadGoal() {
        const stored = localStorage.getItem(GOAL_KEY);
        const parsed = parseFloat(stored);
        return Number.isFinite(parsed) ? parsed : DEFAULT_GOAL;
    }

    function saveGoal(goal) {
        localStorage.setItem(GOAL_KEY, String(goal));
    }

    function loadApiKey() {
        return localStorage.getItem(API_KEY_STORAGE) || DEFAULT_API_KEY;
    }

    function saveApiKey(key) {
        if (key) {
            localStorage.setItem(API_KEY_STORAGE, key);
        } else {
            localStorage.removeItem(API_KEY_STORAGE);
        }
    }

    function todayString() {
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, "0");
        const day = String(now.getDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
    }

    function getDayEntry(days, dateKey) {
        if (!days[dateKey]) {
            days[dateKey] = { breakfast: [], lunch: [], dinner: [] };
        }
        return days[dateKey];
    }

    function renderMeal(meal, items) {
        const list = document.querySelector(`.food-list[data-meal="${meal}"]`);
        list.innerHTML = "";

        let mealTotal = 0;
        items.forEach((item, index) => {
            mealTotal += item.calories;

            const li = document.createElement("li");
            li.className = "food-item";
            li.innerHTML = `
                <span class="food-item-name">${escapeHtml(item.name)}</span>
                <span class="food-item-amount">${item.amount} ${escapeHtml(item.unit)}</span>
                <span class="food-item-calories">${item.calories} kcal</span>
                <button type="button" class="remove-food" data-meal="${meal}" data-index="${index}" aria-label="Remove">&times;</button>
            `;
            list.appendChild(li);
        });

        const totalEl = document.querySelector(
            `.meal[data-meal="${meal}"] .meal-total-value`
        );
        totalEl.textContent = mealTotal;

        return mealTotal;
    }

    function escapeHtml(str) {
        const div = document.createElement("div");
        div.textContent = str;
        return div.innerHTML;
    }

    async function fetchFoods(term, apiKey) {
        const url = `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(apiKey)}&query=${encodeURIComponent(term)}&pageSize=8`;
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`Request failed (${response.status})`);
        }
        const data = await response.json();
        return (data.foods || [])
            .map((food) => {
                const energy = (food.foodNutrients || []).find(
                    (n) => n.nutrientName === "Energy" && n.unitName === "KCAL"
                );
                return energy ? { description: food.description, kcalPer100: energy.value } : null;
            })
            .filter(Boolean);
    }

    async function performSearch(searchEl) {
        const input = searchEl.querySelector(".food-search-input");
        const resultsEl = searchEl.querySelector(".food-search-results");
        const statusEl = searchEl.querySelector(".food-search-status");
        const term = input.value.trim();

        resultsEl.innerHTML = "";
        resultsEl.hidden = true;

        if (!term) return;

        statusEl.hidden = false;
        statusEl.textContent = "Searching...";

        try {
            const foods = await fetchFoods(term, loadApiKey());

            if (foods.length === 0) {
                statusEl.textContent = "No results with calorie data found.";
                return;
            }

            statusEl.hidden = true;
            foods.forEach((food) => {
                const li = document.createElement("li");
                li.className = "food-search-result";
                li.dataset.kcalPer100 = food.kcalPer100;
                li.dataset.description = food.description;
                li.innerHTML = `
                    <span class="food-search-result-name">${escapeHtml(food.description)}</span>
                    <span class="food-search-result-kcal">${Math.round(food.kcalPer100)} kcal/100g</span>
                `;
                resultsEl.appendChild(li);
            });
            resultsEl.hidden = false;
        } catch (err) {
            statusEl.hidden = false;
            statusEl.textContent = "Search failed. Check your connection or API key, then try again.";
        }
    }

    function rescaleCalories(form) {
        const kcalPer100 = parseFloat(form.dataset.kcalPer100);
        if (!Number.isFinite(kcalPer100)) return;

        const gramsPerUnit = GRAMS_PER_UNIT[form.querySelector(".food-unit").value];
        if (!gramsPerUnit) return;

        const amount = parseFloat(form.querySelector(".food-amount").value);
        if (!Number.isFinite(amount)) return;

        const grams = amount * gramsPerUnit;
        form.querySelector(".food-calories").value = Math.round((kcalPer100 * grams) / 100);
    }

    function computeDaySummaries(days) {
        return Object.keys(days).map((dateKey) => {
            let total = 0;
            let entries = 0;
            MEALS.forEach((meal) => {
                (days[dateKey][meal] || []).forEach((item) => {
                    total += item.calories;
                    entries += 1;
                });
            });
            return { dateKey, total, entries };
        });
    }

    function formatDayLabel(dateKey) {
        const [y, m, d] = dateKey.split("-").map(Number);
        return new Date(y, m - 1, d).toLocaleDateString(undefined, {
            year: "numeric",
            month: "short",
            day: "numeric",
        });
    }

    function formatMonthLabel(monthKey) {
        const [y, m] = monthKey.split("-").map(Number);
        return new Date(y, m - 1, 1).toLocaleDateString(undefined, {
            year: "numeric",
            month: "long",
        });
    }

    function groupSummaries(daySummaries, period) {
        if (period === "day") {
            return daySummaries
                .map((s) => ({
                    key: s.dateKey,
                    label: formatDayLabel(s.dateKey),
                    total: s.total,
                    entries: s.entries,
                    days: 1,
                }))
                .sort((a, b) => (a.key < b.key ? 1 : -1));
        }

        const groups = {};
        daySummaries.forEach((s) => {
            const key = period === "month" ? s.dateKey.slice(0, 7) : s.dateKey.slice(0, 4);
            if (!groups[key]) {
                groups[key] = { key, total: 0, entries: 0, days: 0 };
            }
            groups[key].total += s.total;
            groups[key].entries += s.entries;
            groups[key].days += 1;
        });

        return Object.values(groups)
            .map((g) => ({
                ...g,
                label: period === "month" ? formatMonthLabel(g.key) : g.key,
            }))
            .sort((a, b) => (a.key < b.key ? 1 : -1));
    }

    function renderHistory() {
        const days = loadDays();
        const rows = groupSummaries(computeDaySummaries(days), historyPeriod);

        historyBodyEl.innerHTML = "";

        if (rows.length === 0) {
            historyEmptyEl.hidden = false;
            return;
        }
        historyEmptyEl.hidden = true;

        rows.forEach((row) => {
            const avg = row.days > 0 ? Math.round(row.total / row.days) : 0;
            const tr = document.createElement("tr");
            tr.innerHTML = `
                <td>${escapeHtml(row.label)}</td>
                <td>${row.total}</td>
                <td>${avg}</td>
                <td>${row.entries}</td>
            `;
            historyBodyEl.appendChild(tr);
        });
    }

    function render() {
        const days = loadDays();
        const dateKey = dateInput.value || todayString();
        const day = getDayEntry(days, dateKey);

        let dayTotal = 0;
        MEALS.forEach((meal) => {
            dayTotal += renderMeal(meal, day[meal]);
        });

        const goal = loadGoal();
        goalInput.value = goal;

        totalConsumedEl.textContent = dayTotal;
        totalGoalEl.textContent = goal;

        const remaining = goal - dayTotal;
        remainingLabelEl.textContent = remaining < 0 ? "Over goal by" : "Remaining";
        totalRemainingEl.textContent = Math.abs(remaining);

        const percent = goal > 0 ? Math.min((dayTotal / goal) * 100, 100) : 0;
        progressFillEl.style.width = `${percent}%`;
        progressFillEl.classList.toggle("over-goal", remaining < 0);

        renderHistory();
    }

    function addFoodItem(meal, item) {
        const days = loadDays();
        const dateKey = dateInput.value || todayString();
        const day = getDayEntry(days, dateKey);
        day[meal].push(item);
        saveDays(days);
        render();
    }

    function removeFoodItem(meal, index) {
        const days = loadDays();
        const dateKey = dateInput.value || todayString();
        const day = getDayEntry(days, dateKey);
        day[meal].splice(index, 1);
        saveDays(days);
        render();
    }

    document.querySelectorAll(".food-form").forEach((form) => {
        form.addEventListener("submit", (event) => {
            event.preventDefault();
            const meal = form.dataset.meal;
            const name = form.querySelector(".food-name").value.trim();
            const amount = parseFloat(form.querySelector(".food-amount").value);
            const unit = form.querySelector(".food-unit").value;
            const calories = parseFloat(form.querySelector(".food-calories").value);

            if (!name || !Number.isFinite(amount) || !Number.isFinite(calories)) {
                return;
            }

            addFoodItem(meal, { name, amount, unit, calories });
            form.reset();
            delete form.dataset.kcalPer100;
            form.querySelector(".food-name").focus();
        });

        form.querySelector(".food-amount").addEventListener("input", () => rescaleCalories(form));
        form.querySelector(".food-unit").addEventListener("change", () => rescaleCalories(form));
    });

    document.querySelectorAll(".food-list").forEach((list) => {
        list.addEventListener("click", (event) => {
            const button = event.target.closest(".remove-food");
            if (!button) return;
            removeFoodItem(button.dataset.meal, parseInt(button.dataset.index, 10));
        });
    });

    document.querySelectorAll(".food-search").forEach((searchEl) => {
        const meal = searchEl.dataset.meal;
        const input = searchEl.querySelector(".food-search-input");
        const button = searchEl.querySelector(".food-search-btn");
        const resultsEl = searchEl.querySelector(".food-search-results");

        button.addEventListener("click", () => performSearch(searchEl));
        input.addEventListener("keydown", (event) => {
            if (event.key === "Enter") {
                event.preventDefault();
                performSearch(searchEl);
            }
        });

        resultsEl.addEventListener("click", (event) => {
            const item = event.target.closest(".food-search-result");
            if (!item) return;

            const form = document.querySelector(`.food-form[data-meal="${meal}"]`);
            const kcalPer100 = parseFloat(item.dataset.kcalPer100);

            form.querySelector(".food-name").value = item.dataset.description;
            form.querySelector(".food-amount").value = 100;
            form.querySelector(".food-unit").value = "g";
            form.querySelector(".food-calories").value = Math.round(kcalPer100);
            form.dataset.kcalPer100 = kcalPer100;

            resultsEl.hidden = true;
            resultsEl.innerHTML = "";
            input.value = "";
            form.querySelector(".food-amount").focus();
        });
    });

    document.addEventListener("click", (event) => {
        document.querySelectorAll(".food-search-results").forEach((el) => {
            if (!el.hidden && !el.closest(".food-search").contains(event.target)) {
                el.hidden = true;
            }
        });
    });

    apiKeyInput.value = localStorage.getItem(API_KEY_STORAGE) || "";
    apiKeyInput.addEventListener("change", () => {
        saveApiKey(apiKeyInput.value.trim());
    });

    document.querySelectorAll(".history-tab").forEach((tab) => {
        tab.addEventListener("click", () => {
            document.querySelectorAll(".history-tab").forEach((t) => t.classList.remove("active"));
            tab.classList.add("active");
            historyPeriod = tab.dataset.period;
            renderHistory();
        });
    });

    dateInput.addEventListener("change", render);

    goalInput.addEventListener("change", () => {
        const goal = parseFloat(goalInput.value);
        saveGoal(Number.isFinite(goal) ? goal : DEFAULT_GOAL);
        render();
    });

    dateInput.value = todayString();
    render();
})();
