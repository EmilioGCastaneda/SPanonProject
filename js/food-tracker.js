(function () {
    const STORAGE_KEY = "foodTracker.days";
    const GOAL_KEY = "foodTracker.goal";
    const DEFAULT_GOAL = 2000;
    const MEALS = ["breakfast", "lunch", "dinner"];

    const dateInput = document.getElementById("dateInput");
    const goalInput = document.getElementById("goalInput");
    const totalConsumedEl = document.getElementById("totalConsumed");
    const totalGoalEl = document.getElementById("totalGoal");
    const totalRemainingEl = document.getElementById("totalRemaining");
    const remainingLabelEl = document.getElementById("remainingLabel");
    const progressFillEl = document.getElementById("progressFill");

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
            form.querySelector(".food-name").focus();
        });
    });

    document.querySelectorAll(".food-list").forEach((list) => {
        list.addEventListener("click", (event) => {
            const button = event.target.closest(".remove-food");
            if (!button) return;
            removeFoodItem(button.dataset.meal, parseInt(button.dataset.index, 10));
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
