/**
 * Expense & Budget Visualizer — app.js
 *
 * Single-file IIFE module. All application logic lives here.
 * Architecture: MVC-inspired module pattern.
 *   DataManager      — localStorage adapter (data layer)
 *   ExpenseService   — expense CRUD + validation (logic layer)
 *   BudgetService    — budget CRUD + validation (logic layer)
 *   CategoryService  — category CRUD + validation (logic layer)
 *   UIRenderer       — DOM + event wiring (render layer)
 *   ChartRenderer    — Canvas 2D drawing (render layer)
 *   AppController    — bootstrap + coordination
 *
 * No external dependencies. Plain ES5-compatible IIFE wrapping
 * modern ES6+ syntax (runs in latest Chrome/Firefox/Edge/Safari).
 */

(function () {
  'use strict';

  /* ============================================================
     STORAGE KEYS
     ============================================================ */
  var STORAGE_KEYS = {
    EXPENSES:   'ebv_expenses',
    BUDGETS:    'ebv_budgets',
    CATEGORIES: 'ebv_categories',
    THEME:      'ebv_theme'
  };

  /* ============================================================
     DEFAULT CATEGORIES
     ============================================================ */
  var DEFAULT_CATEGORIES = [
    { id: 'food',          name: 'Food',          isCustom: false },
    { id: 'transport',     name: 'Transport',     isCustom: false },
    { id: 'housing',       name: 'Housing',       isCustom: false },
    { id: 'entertainment', name: 'Entertainment', isCustom: false },
    { id: 'health',        name: 'Health',        isCustom: false },
    { id: 'other',         name: 'Other',         isCustom: false },
    { id: 'fun',           name: 'Fun',           isCustom: false }
  ];

  /* ============================================================
     ERROR CLASSES
     ============================================================ */

  /**
   * Thrown when service input validation fails.
   * @param {Object<string,string>} errors  field → message map
   */
  function ValidationError(errors) {
    this.name    = 'ValidationError';
    this.message = 'Validation failed';
    this.errors  = errors || {};
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, ValidationError);
    }
  }
  ValidationError.prototype = Object.create(Error.prototype);
  ValidationError.prototype.constructor = ValidationError;

  /**
   * Thrown when a duplicate category name is detected (case-insensitive).
   * @param {string} message
   */
  function DuplicateError(message) {
    this.name    = 'DuplicateError';
    this.message = message || 'Duplicate entry';
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, DuplicateError);
    }
  }
  DuplicateError.prototype = Object.create(Error.prototype);
  DuplicateError.prototype.constructor = DuplicateError;

  /**
   * Thrown when trying to delete a category that has associated expenses.
   * @param {string} message
   */
  function HasExpensesError(message) {
    this.name    = 'HasExpensesError';
    this.message = message || 'Category has associated expenses';
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, HasExpensesError);
    }
  }
  HasExpensesError.prototype = Object.create(Error.prototype);
  HasExpensesError.prototype.constructor = HasExpensesError;

  /**
   * Thrown when an entity with the given ID is not found.
   * @param {string} message
   */
  function NotFoundError(message) {
    this.name    = 'NotFoundError';
    this.message = message || 'Entity not found';
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, NotFoundError);
    }
  }
  NotFoundError.prototype = Object.create(Error.prototype);
  NotFoundError.prototype.constructor = NotFoundError;

  /**
   * Thrown when a localStorage read/write operation fails.
   * @param {string} message
   */
  function StorageError(message) {
    this.name    = 'StorageError';
    this.message = message || 'Storage operation failed';
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, StorageError);
    }
  }
  StorageError.prototype = Object.create(Error.prototype);
  StorageError.prototype.constructor = StorageError;

  /* ============================================================
     IN-MEMORY APP STATE
     ============================================================ */
  var AppState = {
    activeYear:  new Date().getFullYear(),
    activeMonth: new Date().getMonth() + 1, // 1–12
    editingId:   null,                       // string | null
    theme:       'light'                     // 'light' | 'dark'
  };

  /* ============================================================
     DATA MANAGER
     localStorage adapter — only module that touches localStorage
     ============================================================ */
  var DataManager = {

    /**
     * Load all persisted data from localStorage.
     * Returns safe defaults for any missing key.
     * @returns {{ expenses: Array, budgets: Object, categories: Array, theme: string }}
     */
    loadAll: function () {
      var expenses, budgets, categories, theme;

      try {
        var rawExpenses = localStorage.getItem(STORAGE_KEYS.EXPENSES);
        expenses = rawExpenses ? JSON.parse(rawExpenses) : [];
        if (!Array.isArray(expenses)) { expenses = []; }
      } catch (e) {
        throw new StorageError('Failed to load expenses: ' + e.message);
      }

      try {
        var rawBudgets = localStorage.getItem(STORAGE_KEYS.BUDGETS);
        budgets = rawBudgets ? JSON.parse(rawBudgets) : {};
        if (typeof budgets !== 'object' || Array.isArray(budgets) || budgets === null) {
          budgets = {};
        }
      } catch (e) {
        throw new StorageError('Failed to load budgets: ' + e.message);
      }

      try {
        var rawCategories = localStorage.getItem(STORAGE_KEYS.CATEGORIES);
        categories = rawCategories ? JSON.parse(rawCategories) : [];
        if (!Array.isArray(categories)) { categories = []; }
      } catch (e) {
        throw new StorageError('Failed to load categories: ' + e.message);
      }

      try {
        var rawTheme = localStorage.getItem(STORAGE_KEYS.THEME);
        theme = (rawTheme === 'light' || rawTheme === 'dark') ? rawTheme : null;
      } catch (e) {
        throw new StorageError('Failed to load theme: ' + e.message);
      }

      return {
        expenses:   expenses,
        budgets:    budgets,
        categories: categories,
        theme:      theme
      };
    },

    /**
     * Persist the expenses array to localStorage.
     * @param {Array} expenses
     * @throws {StorageError}
     */
    saveExpenses: function (expenses) {
      try {
        localStorage.setItem(STORAGE_KEYS.EXPENSES, JSON.stringify(expenses));
      } catch (e) {
        throw new StorageError('Failed to save expenses: ' + e.message);
      }
    },

    /**
     * Persist the budgets map to localStorage.
     * @param {Object} budgets  keyed by "YYYY-MM:categoryId"
     * @throws {StorageError}
     */
    saveBudgets: function (budgets) {
      try {
        localStorage.setItem(STORAGE_KEYS.BUDGETS, JSON.stringify(budgets));
      } catch (e) {
        throw new StorageError('Failed to save budgets: ' + e.message);
      }
    },

    /**
     * Persist custom categories to localStorage.
     * @param {Array} categories
     * @throws {StorageError}
     */
    saveCategories: function (categories) {
      try {
        localStorage.setItem(STORAGE_KEYS.CATEGORIES, JSON.stringify(categories));
      } catch (e) {
        throw new StorageError('Failed to save categories: ' + e.message);
      }
    },

    /**
     * Persist the active theme preference.
     * @param {string} theme  'light' | 'dark'
     * @throws {StorageError}
     */
    saveTheme: function (theme) {
      try {
        localStorage.setItem(STORAGE_KEYS.THEME, theme);
      } catch (e) {
        throw new StorageError('Failed to save theme: ' + e.message);
      }
    },

    /**
     * Trigger a JSON file download of the full app state.
     * Filename format: ebv-export-YYYY-MM-DD.json
     * Includes all expenses, budgets, custom categories, and theme.
     */
    exportJSON: function () {
      var stored = DataManager.loadAll();
      var payload = {
        expenses:   stored.expenses,
        budgets:    stored.budgets,
        categories: stored.categories,
        theme:      stored.theme
      };

      var json = JSON.stringify(payload, null, 2);

      // Build filename: ebv-export-YYYY-MM-DD.json
      var now = new Date();
      var yyyy = now.getFullYear();
      var mm   = String(now.getMonth() + 1).padStart(2, '0');
      var dd   = String(now.getDate()).padStart(2, '0');
      var filename = 'ebv-export-' + yyyy + '-' + mm + '-' + dd + '.json';

      // Trigger download via a temporary <a> element
      var blob = new Blob([json], { type: 'application/json' });
      var url  = URL.createObjectURL(blob);
      var a    = document.createElement('a');
      a.href     = url;
      a.download = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    },

    /**
     * Parse and validate an imported JSON file.
     * @param {File} file
     * @returns {Promise<{ expenses: Array, budgets: Object, categories: Array, theme: string|null }>}
     *   Resolves with the parsed data on success.
     *   Rejects with a descriptive Error on malformed JSON or structurally invalid data.
     *   NEVER touches existing localStorage on failure.
     */
    importJSON: function (file) {
      return new Promise(function (resolve, reject) {
        if (!file || !(file instanceof File)) {
          return reject(new Error('Import failed: argument must be a File object.'));
        }

        var reader = new FileReader();

        reader.onload = function (event) {
          var text = event.target.result;
          var parsed;

          // 1. Parse JSON — reject on syntax errors
          try {
            parsed = JSON.parse(text);
          } catch (e) {
            return reject(new Error('Import failed: malformed JSON — ' + e.message));
          }

          // 2. Top-level must be a plain object
          if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
            return reject(new Error('Import failed: JSON root must be an object.'));
          }

          // 3. Validate required top-level keys
          var REQUIRED_KEYS = ['expenses', 'budgets', 'categories'];
          for (var i = 0; i < REQUIRED_KEYS.length; i++) {
            if (!(REQUIRED_KEYS[i] in parsed)) {
              return reject(new Error(
                'Import failed: missing required key "' + REQUIRED_KEYS[i] + '".'
              ));
            }
          }

          // 4. Structural type checks
          if (!Array.isArray(parsed.expenses)) {
            return reject(new Error('Import failed: "expenses" must be an array.'));
          }
          if (typeof parsed.budgets !== 'object' ||
              parsed.budgets === null ||
              Array.isArray(parsed.budgets)) {
            return reject(new Error('Import failed: "budgets" must be an object.'));
          }
          if (!Array.isArray(parsed.categories)) {
            return reject(new Error('Import failed: "categories" must be an array.'));
          }

          // 5. All checks passed — resolve with the parsed data
          //    Do NOT write to localStorage here; the caller (UIRenderer) is
          //    responsible for deciding how to apply the imported data.
          resolve({
            expenses:   parsed.expenses,
            budgets:    parsed.budgets,
            categories: parsed.categories,
            theme:      (parsed.theme === 'light' || parsed.theme === 'dark')
                          ? parsed.theme
                          : null
          });
        };

        reader.onerror = function () {
          reject(new Error('Import failed: could not read the file.'));
        };

        reader.readAsText(file);
      });
    }
  };

  /* ============================================================
     EXPENSE SERVICE
     Owns the in-memory expenses[] array.
     ============================================================ */
  var ExpenseService = {

    /** @type {Array} in-memory expense records */
    _expenses: [],

    /**
     * Seed the service with data loaded from DataManager.
     * @param {Array} expenses
     */
    seed: function (expenses) {
      this._expenses = Array.isArray(expenses) ? expenses : [];
    },

    /**
     * Validate an expense draft.
     * Coerces amount via Number() before validation.
     * @param {Object} draft  { amount, categoryId, date, description }
     * @returns {{ valid: boolean, errors: Object<string,string> }}
     */
    validate: function (draft) {
      var errors = {};

      // Validate amount: coerce then check finite > 0
      var amount = Number(draft.amount);
      if (!isFinite(amount) || amount <= 0) {
        errors.amount = 'Amount must be a positive number.';
      }

      // Validate categoryId: must exist in CategoryService
      var categoryId = draft.categoryId;
      if (!categoryId) {
        errors.categoryId = 'Category is required.';
      } else {
        var categories = CategoryService.getAll();
        var found = false;
        for (var i = 0; i < categories.length; i++) {
          if (categories[i].id === categoryId) {
            found = true;
            break;
          }
        }
        if (!found) {
          errors.categoryId = 'Selected category does not exist.';
        }
      }

      // Validate date: must be a valid YYYY-MM-DD string
      var date = draft.date;
      if (!date) {
        errors.date = 'Date is required.';
      } else {
        // Check format with regex and that it parses as a real calendar date
        var dateRegex = /^\d{4}-\d{2}-\d{2}$/;
        if (!dateRegex.test(date)) {
          errors.date = 'Date must be in YYYY-MM-DD format.';
        } else {
          // Verify it is a real calendar date (e.g. not 2024-02-30)
          var parts = date.split('-');
          var y = parseInt(parts[0], 10);
          var m = parseInt(parts[1], 10);
          var d = parseInt(parts[2], 10);
          var parsed = new Date(y, m - 1, d);
          if (
            parsed.getFullYear() !== y ||
            parsed.getMonth() + 1 !== m ||
            parsed.getDate() !== d
          ) {
            errors.date = 'Date must be a valid calendar date.';
          }
        }
      }

      var valid = Object.keys(errors).length === 0;
      return { valid: valid, errors: errors };
    },

    /**
     * Create a new expense.
     * @param {Object} draft  { amount, categoryId, date, description }
     * @returns {Object}  the created Expense
     * @throws {ValidationError}
     */
    create: function (draft) {
      var result = ExpenseService.validate(draft);
      if (!result.valid) {
        throw new ValidationError(result.errors);
      }

      var id;
      try {
        id = crypto.randomUUID();
      } catch (e) {
        id = Date.now().toString();
      }

      var expense = {
        id:          id,
        amount:      Number(draft.amount),
        categoryId:  draft.categoryId,
        date:        draft.date,
        description: draft.description ? String(draft.description).trim() : ''
      };

      this._expenses.push(expense);
      DataManager.saveExpenses(this._expenses);

      return expense;
    },

    /**
     * Update an existing expense by ID.
     * @param {string} id
     * @param {Object} patch  partial expense fields to update
     * @returns {Object}  the updated Expense
     * @throws {NotFoundError|ValidationError}
     */
    update: function (id, patch) {
      var idx = -1;
      for (var i = 0; i < this._expenses.length; i++) {
        if (this._expenses[i].id === id) {
          idx = i;
          break;
        }
      }

      if (idx === -1) {
        throw new NotFoundError('Expense with id "' + id + '" not found.');
      }

      // Merge patch onto the existing expense
      var existing = this._expenses[idx];
      var merged = {
        id:          existing.id,
        amount:      'amount'      in patch ? patch.amount      : existing.amount,
        categoryId:  'categoryId'  in patch ? patch.categoryId  : existing.categoryId,
        date:        'date'        in patch ? patch.date        : existing.date,
        description: 'description' in patch ? patch.description : existing.description
      };

      // Re-validate the merged result
      var result = ExpenseService.validate(merged);
      if (!result.valid) {
        throw new ValidationError(result.errors);
      }

      // Apply coercion and trimming to the merged record
      merged.amount      = Number(merged.amount);
      merged.description = merged.description ? String(merged.description).trim() : '';

      this._expenses[idx] = merged;
      DataManager.saveExpenses(this._expenses);

      return merged;
    },

    /**
     * Delete an expense by ID.
     * @param {string} id
     * @throws {NotFoundError}
     */
    delete: function (id) {
      var idx = -1;
      for (var i = 0; i < this._expenses.length; i++) {
        if (this._expenses[i].id === id) {
          idx = i;
          break;
        }
      }

      if (idx === -1) {
        throw new NotFoundError('Expense with id "' + id + '" not found.');
      }

      this._expenses.splice(idx, 1);
      DataManager.saveExpenses(this._expenses);
    },

    /**
     * Get all expenses for a given year/month.
     * @param {number} year
     * @param {number} month  1–12
     * @returns {Array}
     */
    getByMonth: function (year, month) {
      var prefix = String(year) + '-' + String(month).padStart(2, '0');
      return this._expenses.filter(function (expense) {
        return expense.date && expense.date.indexOf(prefix) === 0;
      });
    },

    /**
     * Get all expenses.
     * @returns {Array}
     */
    getAll: function () {
      return this._expenses.slice();
    }
  };

  /* ============================================================
     BUDGET SERVICE
     Owns the in-memory budgets map keyed by "YYYY-MM:categoryId".
     ============================================================ */
  var BudgetService = {

    /** @type {Object}  "YYYY-MM:categoryId" → Budget */
    _budgets: {},

    /**
     * Seed the service with data loaded from DataManager.
     * @param {Object} budgets
     */
    seed: function (budgets) {
      // Placeholder — full implementation in Task 6
      this._budgets = (budgets && typeof budgets === 'object') ? budgets : {};
    },

    /**
     * Validate a budget amount.
     * @param {*} amount
     * @returns {{ valid: boolean, errors: Object<string,string> }}
     */
    validate: function (amount) {
      var errors = {};
      if (!Number.isFinite(amount) || amount <= 0) {
        errors.amount = 'Amount must be a positive number.';
      }
      var valid = Object.keys(errors).length === 0;
      return { valid: valid, errors: errors };
    },

    /**
     * Set (upsert) a budget.
     * @param {number} year
     * @param {number} month  1–12
     * @param {string} categoryId
     * @param {number} amount  positive float
     * @returns {Object}  the Budget record
     * @throws {ValidationError}
     */
    set: function (year, month, categoryId, amount) {
      var result = BudgetService.validate(amount);
      if (!result.valid) {
        throw new ValidationError(result.errors);
      }

      var mm = String(month).padStart(2, '0');
      var key = String(year) + '-' + mm + ':' + categoryId;

      var budget = {
        key:        key,
        year:       year,
        month:      month,
        categoryId: categoryId,
        amount:     amount
      };

      BudgetService._budgets[key] = budget;
      DataManager.saveBudgets(BudgetService._budgets);

      return budget;
    },

    /**
     * Get the budget for a specific year/month/category.
     * @param {number} year
     * @param {number} month
     * @param {string} categoryId
     * @returns {Object|null}  Budget or null if not set
     */
    get: function (year, month, categoryId) {
      var mm = String(month).padStart(2, '0');
      var key = String(year) + '-' + mm + ':' + categoryId;
      return BudgetService._budgets[key] || null;
    },

    /**
     * Get all budgets for a given year/month.
     * @param {number} year
     * @param {number} month
     * @returns {Array}
     */
    getForMonth: function (year, month) {
      var results = [];
      var keys = Object.keys(BudgetService._budgets);
      for (var i = 0; i < keys.length; i++) {
        var budget = BudgetService._budgets[keys[i]];
        if (budget.year === year && budget.month === month) {
          results.push(budget);
        }
      }
      return results;
    }
  };

  /* ============================================================
     CATEGORY SERVICE
     Owns the in-memory categories[] array (defaults + customs).
     ============================================================ */
  var CategoryService = {

    /** @type {Array}  custom categories from localStorage */
    _custom: [],

    /**
     * Seed the service with custom categories from DataManager.
     * @param {Array} customCategories
     */
    seed: function (customCategories) {
      this._custom = Array.isArray(customCategories) ? customCategories : [];
    },

    /**
     * Get all categories (defaults + customs) sorted alphabetically by name.
     * @returns {Array<{ id: string, name: string, isCustom: boolean }>}
     */
    getAll: function () {
      var all = DEFAULT_CATEGORIES.concat(this._custom);
      return all.slice().sort(function (a, b) {
        return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
      });
    },

    /**
     * Validate a category name.
     * Trims the name; rejects if empty/whitespace-only or case-insensitively
     * matches any existing category returned by getAll().
     * @param {string} name
     * @returns {{ valid: boolean, errors: Object<string,string> }}
     */
    validate: function (name) {
      var trimmed = (name || '').trim();

      if (trimmed === '') {
        return { valid: false, errors: { name: 'Category name is required.' } };
      }

      var lowerTrimmed = trimmed.toLowerCase();
      var existing = CategoryService.getAll();
      for (var i = 0; i < existing.length; i++) {
        if (existing[i].name.toLowerCase() === lowerTrimmed) {
          return { valid: false, errors: { name: 'A category with this name already exists.' } };
        }
      }

      return { valid: true, errors: {} };
    },

    /**
     * Add a custom category.
     * Trims name, validates, generates an id, persists, and returns the new category.
     * @param {string} name
     * @returns {Object}  the new Category { id, name, isCustom: true }
     * @throws {ValidationError|DuplicateError}
     */
    addCustom: function (name) {
      var trimmed = (name || '').trim();

      var result = CategoryService.validate(trimmed);
      if (!result.valid) {
        // Check if it's a duplicate (name exists) vs generic validation failure
        var lowerTrimmed = trimmed.toLowerCase();
        var existing = CategoryService.getAll();
        var isDuplicate = existing.some(function (c) {
          return c.name.toLowerCase() === lowerTrimmed;
        });
        if (isDuplicate) {
          throw new DuplicateError('A category named "' + trimmed + '" already exists.');
        }
        throw new ValidationError(result.errors);
      }

      var id;
      try {
        id = crypto.randomUUID();
      } catch (e) {
        id = Date.now().toString();
      }

      var newCategory = { id: id, name: trimmed, isCustom: true };
      CategoryService._custom.push(newCategory);
      DataManager.saveCategories(CategoryService._custom);

      return newCategory;
    },

    /**
     * Delete a custom category by ID.
     * Default categories cannot be deleted.
     * @param {string} id
     * @throws {NotFoundError|HasExpensesError}
     */
    delete: function (id) {
      var idx = -1;
      for (var i = 0; i < CategoryService._custom.length; i++) {
        if (CategoryService._custom[i].id === id) {
          idx = i;
          break;
        }
      }

      if (idx === -1) {
        throw new NotFoundError('Custom category with id "' + id + '" not found.');
      }

      if (CategoryService.isInUse(id)) {
        throw new HasExpensesError('Cannot delete category: it is referenced by one or more expenses.');
      }

      CategoryService._custom.splice(idx, 1);
      DataManager.saveCategories(CategoryService._custom);
    },

    /**
     * Check whether a category is referenced by any existing expense.
     * @param {string} id
     * @returns {boolean}
     */
    isInUse: function (id) {
      var expenses = ExpenseService.getAll();
      for (var i = 0; i < expenses.length; i++) {
        if (expenses[i].categoryId === id) {
          return true;
        }
      }
      return false;
    }
  };

  /* ============================================================
     UI RENDERER
     Handles all DOM manipulation and event listener wiring.
     ============================================================ */
  var UIRenderer = {

    /**
     * Initialise the renderer: cache DOM references and wire events.
     * Called once by AppController after DOMContentLoaded.
     * Requirements: 1.1–1.8, 8.3, 8.6
     */
    init: function () {
      // Populate the category dropdown from CategoryService.getAll() (Req 1.1)
      UIRenderer.renderCategoryDropdown();

      // Render the initial expense list for the active month
      UIRenderer.renderExpenseList();

      // Wire the expense form submit handler (Req 1.2–1.8, 8.6)
      var expenseForm = document.getElementById('expense-form');
      if (expenseForm) {
        expenseForm.addEventListener('submit', function (event) {
          UIRenderer.handleExpenseFormSubmit(event);
        });
      }

      // Wire "Cancel Edit" button to clear form and exit edit mode
      var cancelBtn = document.getElementById('expense-cancel-btn');
      if (cancelBtn) {
        cancelBtn.addEventListener('click', function () {
          UIRenderer.clearExpenseForm();
        });
      }

      // Set the month selector value to the active month and wire change handler
      var monthSelector = document.getElementById('month-selector');
      if (monthSelector) {
        var mm = String(AppState.activeMonth).padStart(2, '0');
        monthSelector.value = AppState.activeYear + '-' + mm;
        monthSelector.addEventListener('change', function () {
          if (monthSelector.value) {
            var parts = monthSelector.value.split('-');
            AppState.activeYear  = parseInt(parts[0], 10);
            AppState.activeMonth = parseInt(parts[1], 10);
            UIRenderer.refreshAll();
          }
        });
      }

      // Render initial summary table for the current month (Req 5.1, 5.4)
      UIRenderer.renderSummaryTable();

      // Render budget input forms for all categories (Req 2.1)
      UIRenderer.renderBudgetForms();

      // Render the initial category list (Req 3.2)
      UIRenderer.renderCategoryList();

      // Wire the category form submit handler (Req 3.2–3.5)
      var categoryForm = document.getElementById('category-form');
      if (categoryForm) {
        categoryForm.addEventListener('submit', function (event) {
          UIRenderer.handleCategoryFormSubmit(event);
        });
      }

      // Wire "Export JSON" button (Req 6.4)
      var exportBtn = document.getElementById('export-btn');
      if (exportBtn) {
        exportBtn.addEventListener('click', function () {
          try {
            DataManager.exportJSON();
            UIRenderer.showNotification('Data exported successfully.', 'success');
          } catch (err) {
            UIRenderer.showNotification(
              'Export failed: ' + (err && err.message ? err.message : String(err)),
              'error'
            );
          }
        });
      }

      // Wire "Import JSON" file input (Req 6.5, 6.6)
      var importInput = document.getElementById('import-input');
      if (importInput) {
        importInput.addEventListener('change', function (event) {
          var file = event.target.files && event.target.files[0];
          if (!file) { return; }

          DataManager.importJSON(file).then(function (data) {
            // On success: persist imported data, re-seed services, refresh UI (Req 6.5)
            try {
              DataManager.saveExpenses(data.expenses);
              DataManager.saveBudgets(data.budgets);
              DataManager.saveCategories(data.categories);
              if (data.theme) {
                DataManager.saveTheme(data.theme);
              }
            } catch (saveErr) {
              UIRenderer.showNotification(
                'Import partially failed while saving: ' + (saveErr && saveErr.message ? saveErr.message : String(saveErr)),
                'error'
              );
              // Reset file input and stop — don't re-seed with corrupt partial state
              importInput.value = '';
              return;
            }

            // Re-seed all services from newly saved data
            CategoryService.seed(data.categories);
            ExpenseService.seed(data.expenses);
            BudgetService.seed(data.budgets);

            // Apply imported theme if present
            if (data.theme) {
              AppController._applyTheme(data.theme);
            }

            // Refresh the entire UI
            UIRenderer.refreshAll();
            UIRenderer.showNotification('Data imported successfully.', 'success');

          }).catch(function (err) {
            // On failure: show error WITHOUT modifying state (Req 6.6)
            UIRenderer.showNotification(
              'Import failed: ' + (err && err.message ? err.message : String(err)),
              'error'
            );
          }).finally(function () {
            // Reset file input so the same file can be re-selected if needed
            importInput.value = '';
          });
        });
      }

      // Draw initial charts for the current month (Req 4.1, 4.2, 4.4)
      UIRenderer.renderCharts();
    },

    /**
     * Handle category form submission.
     * Validates the name, shows inline error on failure, adds the category on success.
     * Requirements: 3.2, 3.3, 3.4, 3.5
     * @param {Event} event
     */
    handleCategoryFormSubmit: function (event) {
      event.preventDefault();

      var nameInput  = document.getElementById('category-name-input');
      var errorSpan  = document.getElementById('category-name-error');
      var name       = nameInput ? nameInput.value : '';

      // Clear previous error
      if (errorSpan) { errorSpan.textContent = ''; }
      if (nameInput) { nameInput.removeAttribute('aria-invalid'); }

      // Validate via CategoryService (Req 3.4, 3.5)
      var result = CategoryService.validate(name);
      if (!result.valid) {
        var msg = (result.errors && result.errors.name) ? result.errors.name : 'Invalid category name.';
        if (errorSpan) { errorSpan.textContent = msg; }
        if (nameInput) { nameInput.setAttribute('aria-invalid', 'true'); }
        UIRenderer.announce('Error: ' + msg);
        return;
      }

      // Attempt to add the custom category (Req 3.2, 3.3)
      try {
        CategoryService.addCustom(name);

        // Success — clear input, refresh all views (budget forms need new category row)
        if (nameInput) { nameInput.value = ''; }
        UIRenderer.refreshAll();
        UIRenderer.announce('Category "' + name.trim() + '" added.');

      } catch (err) {
        var errMsg;
        if (err && err.name === 'DuplicateError') {
          errMsg = err.message;
        } else if (err && err.name === 'ValidationError' && err.errors && err.errors.name) {
          errMsg = err.errors.name;
        } else {
          errMsg = err && err.message ? err.message : 'Could not add category.';
        }
        if (errorSpan) { errorSpan.textContent = errMsg; }
        if (nameInput) { nameInput.setAttribute('aria-invalid', 'true'); }
        UIRenderer.announce('Error: ' + errMsg);
      }
    },

    /**
     * Populate the expense category dropdown with current categories.
     * Requirements: 1.1
     */
    renderCategoryDropdown: function () {
      var select = document.getElementById('expense-category');
      if (!select) { return; }

      // Keep the default placeholder option and rebuild the rest
      var categories = CategoryService.getAll();
      // Remove all options except the placeholder (first option, value="")
      while (select.options.length > 1) {
        select.remove(1);
      }

      categories.forEach(function (cat) {
        var opt = document.createElement('option');
        opt.value       = cat.id;
        opt.textContent = cat.name;
        select.appendChild(opt);
      });
    },

    /**
     * Handle expense form submission.
     * Validates input, shows inline errors + aria-live announcement on invalid,
     * creates or updates an expense on valid submit, then clears the form.
     * Requirements: 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 8.3, 8.6
     * @param {Event} event
     */
    handleExpenseFormSubmit: function (event) {
      event.preventDefault();

      var form = event.target;
      UIRenderer.clearFieldErrors(form);

      // Read field values
      var amountInput      = document.getElementById('expense-amount');
      var categorySelect   = document.getElementById('expense-category');
      var dateInput        = document.getElementById('expense-date');
      var descriptionInput = document.getElementById('expense-description');

      var draft = {
        amount:      amountInput      ? amountInput.value      : '',
        categoryId:  categorySelect   ? categorySelect.value   : '',
        date:        dateInput        ? dateInput.value        : '',
        description: descriptionInput ? descriptionInput.value : ''
      };

      // Validate via ExpenseService (Req 1.3, 1.4, 1.5)
      var result = ExpenseService.validate(draft);

      if (!result.valid) {
        // Map ValidationError field names to HTML element IDs
        var fieldIdMap = {
          amount:     'expense-amount',
          categoryId: 'expense-category',
          date:       'expense-date'
        };

        // Display inline errors next to each invalid field (Req 8.3, 8.6)
        var errorMessages = [];
        Object.keys(result.errors).forEach(function (field) {
          var message = result.errors[field];
          var htmlId  = fieldIdMap[field] || field;
          UIRenderer.showFieldError(htmlId, message);
          errorMessages.push(message);
        });

        // Announce all errors in the aria-live region (Req 8.6)
        UIRenderer.announce('Form errors: ' + errorMessages.join('. '));
        return;
      }

      // Valid — create or update depending on edit mode (Req 1.2, 1.6, 1.7)
      try {
        if (AppState.editingId) {
          ExpenseService.update(AppState.editingId, draft);
        } else {
          ExpenseService.create(draft);
        }

        // Clear form and refresh all views on success (Req 1.2, 1.7)
        UIRenderer.clearExpenseForm();
        UIRenderer.refreshAll();

      } catch (err) {
        if (err && err.name === 'ValidationError' && err.errors) {
          // Surface any service-level validation errors the same way
          var fieldIdMap2 = {
            amount:     'expense-amount',
            categoryId: 'expense-category',
            date:       'expense-date'
          };
          var msgs = [];
          Object.keys(err.errors).forEach(function (field) {
            var msg    = err.errors[field];
            var htmlId = fieldIdMap2[field] || field;
            UIRenderer.showFieldError(htmlId, msg);
            msgs.push(msg);
          });
          UIRenderer.announce('Form errors: ' + msgs.join('. '));
        } else {
          UIRenderer.showNotification(
            'Failed to save expense: ' + (err && err.message ? err.message : String(err)),
            'error'
          );
        }
      }
    },

    /**
     * Render the expense list for the active month.
     * Each row shows amount, category name, date, description,
     * and Edit / Delete action buttons.
     * Requirements: 1.2, 1.7, 1.8, 5.5
     */
    renderExpenseList: function () {
      var container = document.getElementById('expense-list-container');
      var countEl   = document.getElementById('expense-count');
      if (!container) { return; }

      var expenses = ExpenseService.getByMonth(AppState.activeYear, AppState.activeMonth);
      var categories = CategoryService.getAll();

      // Helper: resolve category name by id
      function getCategoryName(id) {
        for (var i = 0; i < categories.length; i++) {
          if (categories[i].id === id) { return categories[i].name; }
        }
        return id; // fallback: show the raw id
      }

      // Update the count label (Req 5.5)
      if (countEl) {
        countEl.textContent = expenses.length + (expenses.length === 1 ? ' entry' : ' entries');
      }

      if (expenses.length === 0) {
        container.innerHTML = '<p class="empty-state">No expenses recorded for this month.</p>';
        return;
      }

      // Build an accessible list of expense items
      var ul = document.createElement('ul');
      ul.className = 'expense-list';
      ul.setAttribute('aria-label', 'Expense entries for selected month');

      expenses.forEach(function (expense) {
        var catName = getCategoryName(expense.categoryId);

        // Format amount — simple locale-aware currency display
        var amountStr = '$' + Number(expense.amount).toFixed(2);

        var li = document.createElement('li');
        li.className = 'expense-item';
        li.setAttribute('data-id', expense.id);

        // Info section
        var infoDiv = document.createElement('div');
        infoDiv.className = 'expense-item__info';

        var amountSpan = document.createElement('span');
        amountSpan.className     = 'expense-item__amount';
        amountSpan.textContent   = amountStr;

        var metaSpan = document.createElement('span');
        metaSpan.className   = 'expense-item__meta';
        metaSpan.textContent = catName + ' · ' + expense.date;

        infoDiv.appendChild(amountSpan);
        infoDiv.appendChild(metaSpan);

        if (expense.description) {
          var descSpan = document.createElement('span');
          descSpan.className   = 'expense-item__description';
          descSpan.textContent = expense.description;
          infoDiv.appendChild(descSpan);
        }

        // Action buttons
        var actionsDiv = document.createElement('div');
        actionsDiv.className = 'expense-item__actions';

        // Edit button — populates the form (Req 1.6)
        var editBtn = document.createElement('button');
        editBtn.type      = 'button';
        editBtn.className = 'btn btn-secondary btn-sm';
        editBtn.textContent = 'Edit';
        editBtn.setAttribute('aria-label', 'Edit expense: ' + amountStr + ' for ' + catName + ' on ' + expense.date);
        (function (exp) {
          editBtn.addEventListener('click', function () {
            UIRenderer.populateExpenseForm(exp);
          });
        }(expense));

        // Delete button — removes the expense (Req 1.8)
        var deleteBtn = document.createElement('button');
        deleteBtn.type      = 'button';
        deleteBtn.className = 'btn btn-danger btn-sm';
        deleteBtn.textContent = 'Delete';
        deleteBtn.setAttribute('aria-label', 'Delete expense: ' + amountStr + ' for ' + catName + ' on ' + expense.date);
        (function (expId, expLabel) {
          deleteBtn.addEventListener('click', function () {
            try {
              ExpenseService.delete(expId);
              UIRenderer.refreshAll();
              UIRenderer.announce('Expense deleted: ' + expLabel);
            } catch (err) {
              UIRenderer.showNotification(
                'Could not delete expense: ' + (err && err.message ? err.message : String(err)),
                'error'
              );
            }
          });
        }(expense.id, amountStr + ' for ' + catName));

        actionsDiv.appendChild(editBtn);
        actionsDiv.appendChild(deleteBtn);

        li.appendChild(infoDiv);
        li.appendChild(actionsDiv);
        ul.appendChild(li);
      });

      container.innerHTML = '';
      container.appendChild(ul);
    },

    /**
     * Populate the expense form with data from an existing expense (edit mode).
     * Sets AppState.editingId and makes the Cancel button visible.
     * Requirements: 1.6
     * @param {Object} expense
     */
    populateExpenseForm: function (expense) {
      var amountInput      = document.getElementById('expense-amount');
      var categorySelect   = document.getElementById('expense-category');
      var dateInput        = document.getElementById('expense-date');
      var descriptionInput = document.getElementById('expense-description');
      var editingIdInput   = document.getElementById('expense-editing-id');
      var cancelBtn        = document.getElementById('expense-cancel-btn');
      var formHeading      = document.getElementById('expense-form-heading');
      var submitBtn        = document.getElementById('expense-submit-btn');

      if (amountInput)      { amountInput.value      = expense.amount; }
      if (categorySelect)   { categorySelect.value   = expense.categoryId; }
      if (dateInput)        { dateInput.value        = expense.date; }
      if (descriptionInput) { descriptionInput.value = expense.description || ''; }
      if (editingIdInput)   { editingIdInput.value   = expense.id; }

      // Update AppState so the submit handler knows to call update()
      AppState.editingId = expense.id;

      // Visual cues: show Cancel button, update heading and submit label
      if (cancelBtn)    { cancelBtn.removeAttribute('hidden'); }
      if (formHeading)  { formHeading.textContent = 'Edit Expense'; }
      if (submitBtn)    { submitBtn.textContent   = 'Update Expense'; }

      // Scroll the form into view and focus the first field for accessibility
      if (amountInput) {
        amountInput.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        amountInput.focus();
      }

      UIRenderer.announce('Editing expense. Make your changes and click Update Expense, or click Cancel Edit to discard.');
    },

    /**
     * Clear the expense form and reset edit state.
     * Requirements: 1.2, 1.7
     */
    clearExpenseForm: function () {
      var form        = document.getElementById('expense-form');
      var cancelBtn   = document.getElementById('expense-cancel-btn');
      var formHeading = document.getElementById('expense-form-heading');
      var submitBtn   = document.getElementById('expense-submit-btn');

      if (form) {
        form.reset();
        UIRenderer.clearFieldErrors(form);
      }

      var editingIdInput = document.getElementById('expense-editing-id');
      if (editingIdInput) { editingIdInput.value = ''; }

      // Reset AppState
      AppState.editingId = null;

      // Reset visual cues
      if (cancelBtn)    { cancelBtn.setAttribute('hidden', ''); }
      if (formHeading)  { formHeading.textContent = 'Add Expense'; }
      if (submitBtn)    { submitBtn.textContent   = 'Save Expense'; }
    },

    /**
     * Render the monthly summary table.
     * Displays each category with: total spent, budget (if set), remaining/overage.
     * Highlights rows where spent >= budget with the 'over-budget' CSS class.
     * Updates the total-spent and total-entries display elements.
     * Requirements: 2.3, 2.4, 2.6, 5.1, 5.2, 5.3, 5.4, 5.5
     */
    renderSummaryTable: function () {
      var container      = document.getElementById('summary-table-container');
      var totalAmountEl  = document.getElementById('total-spent-amount');
      var totalCountEl   = document.getElementById('total-entries-count');
      if (!container) { return; }

      var categories = CategoryService.getAll();
      var expenses   = ExpenseService.getByMonth(AppState.activeYear, AppState.activeMonth);
      var budgets    = BudgetService.getForMonth(AppState.activeYear, AppState.activeMonth);

      // Build a map: categoryId → total spent for this month
      var spentMap = {};
      var grandTotal = 0;
      expenses.forEach(function (expense) {
        if (!spentMap[expense.categoryId]) {
          spentMap[expense.categoryId] = 0;
        }
        spentMap[expense.categoryId] += expense.amount;
        grandTotal += expense.amount;
      });

      // Build a map: categoryId → budget amount (or null if not set)
      var budgetMap = {};
      budgets.forEach(function (b) {
        budgetMap[b.categoryId] = b.amount;
      });

      // Update the totals header (Req 5.2, 5.5)
      if (totalAmountEl) {
        totalAmountEl.textContent = '$' + grandTotal.toFixed(2);
      }
      if (totalCountEl) {
        totalCountEl.textContent = String(expenses.length);
      }

      // Also update #expense-count in the expense list section (Req 5.5)
      var expenseCountEl = document.getElementById('expense-count');
      if (expenseCountEl) {
        expenseCountEl.textContent = expenses.length + (expenses.length === 1 ? ' entry' : ' entries');
      }

      // Filter to only categories that have either spending or a budget set
      // Always show all categories so users can see budgets even with zero spending
      var rows = categories.map(function (cat) {
        var spent  = spentMap[cat.id]  || 0;
        var budget = (cat.id in budgetMap) ? budgetMap[cat.id] : null;
        return { cat: cat, spent: spent, budget: budget };
      });

      // If no expenses and no budgets, show empty state
      var hasData = expenses.length > 0 || budgets.length > 0;
      if (!hasData) {
        container.innerHTML = '<p class="empty-state">No data for this month.</p>';
        return;
      }

      // Build the accessible summary table (Req 5.3, 2.3, 2.4, 2.6)
      var table = document.createElement('table');
      table.className = 'summary-table';
      table.setAttribute('aria-label', 'Monthly spending summary by category');

      // Table header
      var thead = document.createElement('thead');
      var headerRow = document.createElement('tr');
      ['Category', 'Spent', 'Budget', 'Remaining / Overage'].forEach(function (label) {
        var th = document.createElement('th');
        th.scope = 'col';
        th.textContent = label;
        headerRow.appendChild(th);
      });
      thead.appendChild(headerRow);
      table.appendChild(thead);

      // Table body
      var tbody = document.createElement('tbody');

      rows.forEach(function (row) {
        var tr = document.createElement('tr');

        var isOverBudget = row.budget !== null && row.spent >= row.budget;

        // Apply over-budget class for visual highlight (Req 2.4)
        if (isOverBudget) {
          tr.className = 'over-budget';
        }

        // Category name cell
        var tdName = document.createElement('td');
        tdName.textContent = row.cat.name;
        if (isOverBudget) {
          var badge = document.createElement('span');
          badge.className = 'overage-badge';
          badge.textContent = '!';
          badge.setAttribute('aria-label', 'Over budget');
          tdName.appendChild(badge);
        }
        tr.appendChild(tdName);

        // Spent cell
        var tdSpent = document.createElement('td');
        tdSpent.textContent = '$' + row.spent.toFixed(2);
        tr.appendChild(tdSpent);

        // Budget cell (Req 2.6 — show "No budget set" when none)
        var tdBudget = document.createElement('td');
        if (row.budget !== null) {
          tdBudget.textContent = '$' + row.budget.toFixed(2);
        } else {
          tdBudget.textContent = 'No budget set';
          tdBudget.className = 'summary-table__no-budget';
        }
        tr.appendChild(tdBudget);

        // Remaining / Overage cell
        var tdRemaining = document.createElement('td');
        if (row.budget !== null) {
          var diff = row.budget - row.spent;
          if (diff >= 0) {
            tdRemaining.textContent = '$' + diff.toFixed(2) + ' left';
            tdRemaining.className = 'summary-table__remaining';
          } else {
            tdRemaining.textContent = '$' + Math.abs(diff).toFixed(2) + ' over';
            tdRemaining.className = 'summary-table__overage';
          }
        } else {
          tdRemaining.textContent = '—';
        }
        tr.appendChild(tdRemaining);

        tbody.appendChild(tr);
      });

      // Total row (Req 5.2)
      var totalTr = document.createElement('tr');
      totalTr.className = 'summary-total-row';

      var tdTotalLabel = document.createElement('td');
      tdTotalLabel.textContent = 'Total';
      tdTotalLabel.setAttribute('scope', 'row');
      totalTr.appendChild(tdTotalLabel);

      var tdTotalSpent = document.createElement('td');
      tdTotalSpent.textContent = '$' + grandTotal.toFixed(2);
      totalTr.appendChild(tdTotalSpent);

      // Sum of all budgets that have been set
      var totalBudget = budgets.reduce(function (sum, b) { return sum + b.amount; }, 0);
      var tdTotalBudget = document.createElement('td');
      tdTotalBudget.textContent = budgets.length > 0 ? '$' + totalBudget.toFixed(2) : '—';
      totalTr.appendChild(tdTotalBudget);

      var tdTotalRemaining = document.createElement('td');
      if (budgets.length > 0) {
        var totalDiff = totalBudget - grandTotal;
        tdTotalRemaining.textContent = totalDiff >= 0
          ? '$' + totalDiff.toFixed(2) + ' left'
          : '$' + Math.abs(totalDiff).toFixed(2) + ' over';
      } else {
        tdTotalRemaining.textContent = '—';
      }
      totalTr.appendChild(tdTotalRemaining);

      tbody.appendChild(totalTr);
      table.appendChild(tbody);

      container.innerHTML = '';
      container.appendChild(table);
    },

    /**
     * Render the budget input forms for all categories.
     * For each category, renders a labeled number input pre-filled with
     * the existing budget amount (if any) and a "Set Budget" button.
     * On submit: validates via BudgetService.validate(), shows inline
     * error on invalid, or calls BudgetService.set() and refreshes views.
     * Requirements: 2.1, 2.2, 2.5
     */
    renderBudgetForms: function () {
      var container = document.getElementById('budget-form-container');
      if (!container) { return; }

      var categories = CategoryService.getAll();
      var budgets    = BudgetService.getForMonth(AppState.activeYear, AppState.activeMonth);

      // Build a map: categoryId → existing budget amount (or null)
      var budgetMap = {};
      budgets.forEach(function (b) {
        budgetMap[b.categoryId] = b.amount;
      });

      if (categories.length === 0) {
        container.innerHTML = '<p class="empty-state">No categories available.</p>';
        return;
      }

      container.innerHTML = '';

      categories.forEach(function (cat) {
        var existingAmount = (cat.id in budgetMap) ? budgetMap[cat.id] : '';

        // Wrapper row
        var rowDiv = document.createElement('div');
        rowDiv.className = 'budget-form-item';

        // Label
        var label = document.createElement('label');
        var inputId = 'budget-input-' + cat.id;
        label.setAttribute('for', inputId);
        label.className = 'form-label budget-form-item__label';
        label.textContent = cat.name;

        // Number input
        var input = document.createElement('input');
        input.type        = 'number';
        input.id          = inputId;
        input.className   = 'form-input budget-form-item__input';
        input.min         = '0.01';
        input.step        = '0.01';
        input.placeholder = '0.00';
        input.value       = existingAmount !== '' ? Number(existingAmount).toFixed(2) : '';
        input.setAttribute('aria-label', 'Budget for ' + cat.name);
        input.setAttribute('aria-describedby', 'budget-error-' + cat.id);

        // Set Budget button
        var btn = document.createElement('button');
        btn.type      = 'button';
        btn.className = 'btn btn-primary btn-sm';
        btn.textContent = 'Set Budget';

        // Inline error span
        var errorSpan = document.createElement('span');
        errorSpan.id        = 'budget-error-' + cat.id;
        errorSpan.className = 'budget-form-item__error';
        errorSpan.setAttribute('role', 'alert');
        errorSpan.setAttribute('aria-live', 'polite');

        // Click handler — validate, then set
        (function (categoryId, catName, inp, errSpan) {
          btn.addEventListener('click', function () {
            // Clear previous error
            errSpan.textContent = '';
            inp.removeAttribute('aria-invalid');

            var raw    = inp.value;
            var amount = Number(raw);

            // Validate
            var result = BudgetService.validate(amount);
            if (!result.valid) {
              // Show inline error (Req 2.5)
              inp.setAttribute('aria-invalid', 'true');
              errSpan.textContent = result.errors.amount || 'Invalid amount.';
              UIRenderer.announce('Budget error for ' + catName + ': ' + errSpan.textContent);
              return;
            }

            // Persist (Req 2.1, 2.2)
            try {
              BudgetService.set(AppState.activeYear, AppState.activeMonth, categoryId, amount);
              UIRenderer.renderSummaryTable();
              UIRenderer.refreshAll();
              UIRenderer.announce('Budget for ' + catName + ' set to $' + amount.toFixed(2));
            } catch (err) {
              errSpan.textContent = err && err.message ? err.message : 'Could not save budget.';
              UIRenderer.announce('Failed to save budget for ' + catName + ': ' + errSpan.textContent);
            }
          });
        }(cat.id, cat.name, input, errorSpan));

        rowDiv.appendChild(label);
        rowDiv.appendChild(input);
        rowDiv.appendChild(btn);
        rowDiv.appendChild(errorSpan);

        container.appendChild(rowDiv);
      });
    },

    /**
     * Render the category management list.
     * Shows default categories (non-deletable) and custom categories with
     * a Delete button each.
     * Requirements: 3.2, 3.3, 3.6, 3.7
     */
    renderCategoryList: function () {
      var container = document.getElementById('category-list-container');
      if (!container) { return; }

      var categories = CategoryService.getAll();

      if (categories.length === 0) {
        container.innerHTML = '<p class="empty-state">No categories available.</p>';
        return;
      }

      var ul = document.createElement('ul');
      ul.className = 'category-list';
      ul.setAttribute('aria-label', 'Category list');

      categories.forEach(function (cat) {
        var li = document.createElement('li');
        li.className = 'category-item' + (cat.isCustom ? '' : ' category-item--default');
        li.setAttribute('data-id', cat.id);

        var nameSpan = document.createElement('span');
        nameSpan.className   = 'category-item__name';
        nameSpan.textContent = cat.name + (cat.isCustom ? '' : ' (default)');

        li.appendChild(nameSpan);

        if (cat.isCustom) {
          var deleteBtn = document.createElement('button');
          deleteBtn.type      = 'button';
          deleteBtn.className = 'btn btn-danger btn-sm';
          deleteBtn.textContent = 'Delete';
          deleteBtn.setAttribute('aria-label', 'Delete category: ' + cat.name);

          (function (catId, catName) {
            deleteBtn.addEventListener('click', function () {
              try {
                // Attempt normal deletion — throws HasExpensesError if in use (Req 3.7)
                CategoryService.delete(catId);
                UIRenderer.refreshAll();
                UIRenderer.announce('Category "' + catName + '" deleted.');
              } catch (err) {
                if (err && err.name === 'HasExpensesError') {
                  // Show native confirmation dialog (Req 3.7)
                  UIRenderer._showDeleteCategoryDialog(catId, catName);
                } else {
                  UIRenderer.showNotification(
                    'Could not delete category: ' + (err && err.message ? err.message : String(err)),
                    'error'
                  );
                }
              }
            });
          }(cat.id, cat.name));

          li.appendChild(deleteBtn);
        }

        ul.appendChild(li);
      });

      container.innerHTML = '';
      container.appendChild(ul);
    },

    /**
     * Show the delete-category confirmation dialog (Req 3.7).
     * If the user confirms, all expenses in that category are deleted first,
     * then the category itself is deleted.
     * @param {string} catId
     * @param {string} catName
     */
    _showDeleteCategoryDialog: function (catId, catName) {
      var dialog      = document.getElementById('delete-category-dialog');
      var confirmBtn  = document.getElementById('delete-dialog-confirm');
      var cancelBtn   = document.getElementById('delete-dialog-cancel');
      var descEl      = document.getElementById('delete-dialog-desc');

      if (!dialog) {
        // Fallback: use window.confirm if dialog element isn't present
        if (window.confirm(
          'Category "' + catName + '" has associated expenses. Delete it and all its expenses?'
        )) {
          UIRenderer._forceDeleteCategory(catId, catName);
        }
        return;
      }

      // Update dialog description with the category name
      if (descEl) {
        descEl.textContent =
          'Category "' + catName + '" has associated expenses. ' +
          'Deleting it will also remove all those expenses. ' +
          'Are you sure you want to continue?';
      }

      // Wire confirm button — do it fresh each time to avoid duplicate listeners
      var newConfirmBtn = confirmBtn.cloneNode(true);
      confirmBtn.parentNode.replaceChild(newConfirmBtn, confirmBtn);

      var newCancelBtn = cancelBtn.cloneNode(true);
      cancelBtn.parentNode.replaceChild(newCancelBtn, cancelBtn);

      newConfirmBtn.addEventListener('click', function () {
        dialog.close();
        UIRenderer._forceDeleteCategory(catId, catName);
      });

      newCancelBtn.addEventListener('click', function () {
        dialog.close();
        UIRenderer.announce('Category deletion cancelled.');
      });

      dialog.showModal();
    },

    /**
     * Force-delete a category by first removing all its associated expenses,
     * then deleting the category itself.
     * @param {string} catId
     * @param {string} catName
     */
    _forceDeleteCategory: function (catId, catName) {
      try {
        // Remove all expenses that reference this category
        var allExpenses = ExpenseService.getAll();
        allExpenses.forEach(function (expense) {
          if (expense.categoryId === catId) {
            try { ExpenseService.delete(expense.id); } catch (e) { /* ignore */ }
          }
        });

        // Now the category is no longer in use — delete it
        CategoryService.delete(catId);

        // Refresh the entire UI
        UIRenderer.refreshAll();
        UIRenderer.announce('Category "' + catName + '" and its expenses have been deleted.');
      } catch (err) {
        UIRenderer.showNotification(
          'Could not delete category: ' + (err && err.message ? err.message : String(err)),
          'error'
        );
      }
    },

    /**
     * Display a non-blocking toast notification.
     * Creates a toast <div> with a close button and auto-dismisses after 5 s.
     * Announces the message via the #notifications aria-live region (Req 8.6).
     * Requirements: 6.3
     * @param {string} message
     * @param {'info'|'success'|'error'|'warning'} [type='info']
     */
    showNotification: function (message, type) {
      var resolvedType = (type === 'info' || type === 'success' || type === 'error' || type === 'warning')
        ? type : 'info';

      var container = document.getElementById('notifications');
      if (!container) { return; }

      // Build toast element
      var toast = document.createElement('div');
      toast.className = 'notification notification--' + resolvedType;
      toast.setAttribute('role', 'status');

      // Message text
      var msgSpan = document.createElement('span');
      msgSpan.className   = 'notification__message';
      msgSpan.textContent = message;

      // Close button (×)
      var closeBtn = document.createElement('button');
      closeBtn.type      = 'button';
      closeBtn.className = 'notification__close';
      closeBtn.setAttribute('aria-label', 'Dismiss notification');
      closeBtn.textContent = '×';

      toast.appendChild(msgSpan);
      toast.appendChild(closeBtn);
      container.appendChild(toast);

      // Helper: animate out then remove
      function dismiss() {
        toast.classList.add('notification--hiding');
        // Remove after the CSS transition completes (200 ms matches slide-in)
        setTimeout(function () {
          if (toast.parentNode) { toast.parentNode.removeChild(toast); }
        }, 200);
      }

      // Manual close
      closeBtn.addEventListener('click', function () {
        dismiss();
      });

      // Auto-dismiss after 5 seconds (Req 6.3)
      var autoTimer = setTimeout(function () {
        dismiss();
      }, 5000);

      // If the user manually closes before the timer fires, clear the timer
      closeBtn.addEventListener('click', function () {
        clearTimeout(autoTimer);
      }, { once: true });
    },

    /**
     * Show an inline validation error for a specific form field.
     * Marks the input as aria-invalid and sets the associated error span text.
     * Requirements: 8.3, 8.6
     * @param {string} fieldId   the input element's id
     * @param {string} message
     */
    showFieldError: function (fieldId, message) {
      var input = document.getElementById(fieldId);
      if (input) {
        input.setAttribute('aria-invalid', 'true');
      }

      // The error span is expected to have id = fieldId + '-error'
      var errorSpan = document.getElementById(fieldId + '-error');
      if (errorSpan) {
        errorSpan.textContent = message;
      }
    },

    /**
     * Clear all inline validation errors from a form.
     * Removes aria-invalid attribute and empties all field-error spans.
     * @param {HTMLFormElement} form
     */
    clearFieldErrors: function (form) {
      if (!form) { return; }

      // Clear aria-invalid on all inputs in the form
      var inputs = form.querySelectorAll('[aria-invalid]');
      inputs.forEach(function (el) {
        el.removeAttribute('aria-invalid');
      });

      // Empty all field-error spans inside the form
      var errorSpans = form.querySelectorAll('.field-error');
      errorSpans.forEach(function (span) {
        span.textContent = '';
      });

      // Also clear the form-level errors div
      var formErrors = form.querySelector('.form-errors');
      if (formErrors) {
        formErrors.textContent = '';
      }
    },

    /**
     * Announce a message to screen readers via the aria-live region.
     * Requirements: 8.6
     * @param {string} message
     */
    announce: function (message) {
      var announcer = document.getElementById('sr-announcer');
      if (!announcer) { return; }

      // Clear then set — ensures the same message re-announces if repeated
      announcer.textContent = '';
      // Use a small timeout so the DOM mutation is noticed by screen readers
      setTimeout(function () {
        announcer.textContent = message;
      }, 50);
    },

    /**
     * Build the pie chart data from the current active month.
     * Returns { label, value, color }[] for categories with spending > 0.
     * @returns {Array<{ label: string, value: number, color: string }>}
     */
    _buildPieChartData: function () {
      var categories = CategoryService.getAll();
      var expenses   = ExpenseService.getByMonth(AppState.activeYear, AppState.activeMonth);

      // Sum spending per category
      var spentMap = {};
      expenses.forEach(function (e) {
        spentMap[e.categoryId] = (spentMap[e.categoryId] || 0) + e.amount;
      });

      var result = [];
      var colorIdx = 0;
      categories.forEach(function (cat) {
        var spent = spentMap[cat.id] || 0;
        if (spent > 0) {
          result.push({
            label: cat.name,
            value: spent,
            color: CHART_COLORS[colorIdx % CHART_COLORS.length]
          });
          colorIdx++;
        }
      });
      return result;
    },

    /**
     * Build the bar chart data from the current active month.
     * Returns { label, spent, budget }[] for all categories.
     * @returns {Array<{ label: string, spent: number, budget: number|null }>}
     */
    _buildBarChartData: function () {
      var categories = CategoryService.getAll();
      var expenses   = ExpenseService.getByMonth(AppState.activeYear, AppState.activeMonth);
      var budgets    = BudgetService.getForMonth(AppState.activeYear, AppState.activeMonth);

      // Sum spending per category
      var spentMap = {};
      expenses.forEach(function (e) {
        spentMap[e.categoryId] = (spentMap[e.categoryId] || 0) + e.amount;
      });

      // Map budgets per category
      var budgetMap = {};
      budgets.forEach(function (b) {
        budgetMap[b.categoryId] = b.amount;
      });

      var result = [];
      categories.forEach(function (cat) {
        var spent  = spentMap[cat.id] || 0;
        var budget = (cat.id in budgetMap) ? budgetMap[cat.id] : null;
        // Only include if there's spending or a budget set
        if (spent > 0 || budget !== null) {
          result.push({
            label:  cat.name,
            spent:  spent,
            budget: budget
          });
        }
      });
      return result;
    },

    /**
     * Render both charts (pie and bar) using the current active-month data.
     * Requirements: 4.1, 4.2, 4.3, 4.4
     */
    renderCharts: function () {
      var pieCanvas = document.getElementById('pie-chart');
      var barCanvas = document.getElementById('bar-chart');

      var pieData = UIRenderer._buildPieChartData();
      var barData = UIRenderer._buildBarChartData();

      if (pieCanvas) {
        ChartRenderer.drawPieChart(pieCanvas, pieData);
      }
      if (barCanvas) {
        ChartRenderer.drawBarChart(barCanvas, barData);
      }
    },

    /**
     * Trigger a full view refresh (list + summary + budgets + charts).
     * Requirements: 4.3 — charts update whenever the active month changes.
     */
    refreshAll: function () {
      UIRenderer.renderExpenseList();
      UIRenderer.renderCategoryDropdown();
      UIRenderer.renderSummaryTable();
      UIRenderer.renderBudgetForms();
      UIRenderer.renderCategoryList();
      UIRenderer.renderCharts();
    }
  };

  /* ============================================================
     CHART COLORS
     10+ distinct accessible colors used for pie slices and chart elements.
     Requirements: 4.1, 4.2
     ============================================================ */
  var CHART_COLORS = [
    '#e74c3c', // red
    '#3498db', // blue
    '#2ecc71', // green
    '#f39c12', // orange
    '#9b59b6', // purple
    '#1abc9c', // teal
    '#e67e22', // dark orange
    '#34495e', // dark blue-grey
    '#e91e63', // pink
    '#00bcd4', // cyan
    '#8bc34a', // light green
    '#ff5722'  // deep orange
  ];

  /* ============================================================
     CHART RENDERER
     Draws charts using the Canvas 2D API. No SVG or external libs.
     Requirements: 4.1, 4.2, 4.3, 4.4, 4.5
     ============================================================ */
  var ChartRenderer = {

    /**
     * Clear a canvas element by erasing all pixels.
     * @param {HTMLCanvasElement} canvas
     */
    clear: function (canvas) {
      if (canvas && canvas.getContext) {
        var ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    },

    /**
     * Draw an empty-state text message centered on the canvas.
     * Used when there is no data to display (Req 4.4).
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} width
     * @param {number} height
     * @param {string} [message]
     */
    _drawEmptyState: function (ctx, width, height, message) {
      var text = message || 'No expenses this month.';
      ctx.save();
      ctx.font = '14px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillStyle = '#888';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, width / 2, height / 2);
      ctx.restore();
    },

    /**
     * Draw a pie chart on the given canvas.
     * Always clears the canvas first (Req 4.3).
     * Shows an empty-state message when data is empty (Req 4.4).
     * Renders proportional arc slices from { label, value, color }[].
     * Adds a legend below the pie with color swatches and labels.
     * Requirements: 4.1, 4.3, 4.4, 4.5
     * @param {HTMLCanvasElement} canvas
     * @param {Array<{ label: string, value: number, color: string }>} data
     */
    drawPieChart: function (canvas, data) {
      if (!canvas || !canvas.getContext) { return; }

      // Always clear first (Req 4.3)
      ChartRenderer.clear(canvas);

      var ctx    = canvas.getContext('2d');
      var width  = canvas.width;
      var height = canvas.height;

      // Empty state (Req 4.4)
      if (!data || data.length === 0) {
        ChartRenderer._drawEmptyState(ctx, width, height);
        return;
      }

      // Compute total for proportions
      var total = 0;
      for (var i = 0; i < data.length; i++) {
        total += data[i].value;
      }
      if (total <= 0) {
        ChartRenderer._drawEmptyState(ctx, width, height);
        return;
      }

      // Layout: reserve space for legend at the bottom
      var legendLineHeight = 20;
      var legendPadding    = 8;
      var legendHeight     = data.length * legendLineHeight + legendPadding * 2;
      var pieAreaHeight    = height - legendHeight;
      var centerX          = width / 2;
      var centerY          = pieAreaHeight / 2;
      var radius           = Math.min(width / 2, pieAreaHeight / 2) * 0.82;

      // Draw pie slices
      var startAngle = -Math.PI / 2; // Start at 12 o'clock
      for (var j = 0; j < data.length; j++) {
        var slice     = data[j];
        var sliceAngle = (slice.value / total) * (Math.PI * 2);
        var endAngle  = startAngle + sliceAngle;

        ctx.beginPath();
        ctx.moveTo(centerX, centerY);
        ctx.arc(centerX, centerY, radius, startAngle, endAngle);
        ctx.closePath();

        ctx.fillStyle = slice.color || CHART_COLORS[j % CHART_COLORS.length];
        ctx.fill();

        // Thin white border between slices for clarity
        ctx.strokeStyle = '#fff';
        ctx.lineWidth   = 1.5;
        ctx.stroke();

        startAngle = endAngle;
      }

      // Draw legend below the pie
      var legendY     = pieAreaHeight + legendPadding;
      var swatchSize  = 12;
      var swatchGap   = 6;
      var textOffsetX = 20; // label starts after swatch

      ctx.font         = '12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textBaseline = 'top';

      for (var k = 0; k < data.length; k++) {
        var item        = data[k];
        var itemColor   = item.color || CHART_COLORS[k % CHART_COLORS.length];
        var yPos        = legendY + k * legendLineHeight;
        var pct         = ((item.value / total) * 100).toFixed(1) + '%';
        var labelText   = item.label + ' (' + pct + ')';

        // Color swatch
        ctx.fillStyle = itemColor;
        ctx.fillRect(legendPadding, yPos + (legendLineHeight - swatchSize) / 2, swatchSize, swatchSize);

        // Label text
        ctx.fillStyle  = '#555';
        ctx.textAlign  = 'left';
        ctx.fillText(labelText, legendPadding + swatchSize + swatchGap, yPos + (legendLineHeight - 12) / 2);
      }
    },

    /**
     * Draw a bar chart on the given canvas.
     * Always clears the canvas first (Req 4.3).
     * Shows an empty-state message when data is empty (Req 4.4).
     * Draws grouped bars: blue for "spent", orange for "budget" (omitted if null).
     * Draws category labels on the x-axis.
     * Requirements: 4.2, 4.3, 4.4, 4.5
     * @param {HTMLCanvasElement} canvas
     * @param {Array<{ label: string, spent: number, budget: number|null }>} data
     */
    drawBarChart: function (canvas, data) {
      if (!canvas || !canvas.getContext) { return; }

      // Always clear first (Req 4.3)
      ChartRenderer.clear(canvas);

      var ctx    = canvas.getContext('2d');
      var width  = canvas.width;
      var height = canvas.height;

      // Empty state (Req 4.4)
      if (!data || data.length === 0) {
        ChartRenderer._drawEmptyState(ctx, width, height);
        return;
      }

      // Also treat all-zero data as empty
      var hasAnyValue = false;
      for (var i = 0; i < data.length; i++) {
        if (data[i].spent > 0 || (data[i].budget !== null && data[i].budget > 0)) {
          hasAnyValue = true;
          break;
        }
      }
      if (!hasAnyValue) {
        ChartRenderer._drawEmptyState(ctx, width, height);
        return;
      }

      // Layout constants
      var paddingTop    = 20;
      var paddingBottom = 50;  // room for x-axis labels
      var paddingLeft   = 50;  // room for y-axis labels
      var paddingRight  = 16;
      var legendHeight  = 24;
      var chartTop      = paddingTop;
      var chartBottom   = height - paddingBottom - legendHeight;
      var chartLeft     = paddingLeft;
      var chartRight    = width - paddingRight;
      var chartWidth    = chartRight - chartLeft;
      var chartHeight   = chartBottom - chartTop;

      // Find the max value to scale bars
      var maxVal = 0;
      for (var m = 0; m < data.length; m++) {
        if (data[m].spent > maxVal) { maxVal = data[m].spent; }
        if (data[m].budget !== null && data[m].budget > maxVal) { maxVal = data[m].budget; }
      }
      // Pad the top by 10% so bars don't touch the ceiling
      maxVal = maxVal * 1.1;
      if (maxVal <= 0) { maxVal = 1; }

      // Determine bar layout
      var numCategories = data.length;
      var groupWidth    = chartWidth / numCategories;
      var barPadding    = groupWidth * 0.15;
      var SPENT_COLOR   = '#3498db'; // blue
      var BUDGET_COLOR  = '#f39c12'; // orange

      // Draw Y-axis ticks and labels
      var numTicks = 4;
      ctx.save();
      ctx.font      = '10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillStyle = '#888';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle  = '#ddd';
      ctx.lineWidth    = 0.5;

      for (var t = 0; t <= numTicks; t++) {
        var tickVal = (maxVal / numTicks) * t;
        var tickY   = chartBottom - (tickVal / maxVal) * chartHeight;

        // Horizontal grid line
        ctx.beginPath();
        ctx.moveTo(chartLeft, tickY);
        ctx.lineTo(chartRight, tickY);
        ctx.stroke();

        // Y-axis label: format compactly
        var labelVal = tickVal >= 1000
          ? '$' + (tickVal / 1000).toFixed(1) + 'k'
          : '$' + tickVal.toFixed(0);
        ctx.fillText(labelVal, chartLeft - 4, tickY);
      }
      ctx.restore();

      // Draw bars for each category
      ctx.save();
      ctx.font         = '10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textBaseline = 'top';
      ctx.textAlign    = 'center';

      for (var n = 0; n < data.length; n++) {
        var item      = data[n];
        var groupX    = chartLeft + n * groupWidth;
        var hasBudget = item.budget !== null && item.budget > 0;

        // Determine individual bar widths within the group
        var innerWidth = groupWidth - barPadding * 2;
        var barWidth, spentX, budgetX;

        if (hasBudget) {
          barWidth = (innerWidth - 2) / 2; // 2px gap between pair
          spentX   = groupX + barPadding;
          budgetX  = spentX + barWidth + 2;
        } else {
          barWidth = innerWidth;
          spentX   = groupX + barPadding;
        }

        // Draw spent bar
        var spentBarHeight = (item.spent / maxVal) * chartHeight;
        var spentBarY      = chartBottom - spentBarHeight;
        ctx.fillStyle = SPENT_COLOR;
        ctx.fillRect(spentX, spentBarY, barWidth, spentBarHeight);

        // Draw budget bar (only when budget is set — Req 4.2)
        if (hasBudget) {
          var budgetBarHeight = (item.budget / maxVal) * chartHeight;
          var budgetBarY      = chartBottom - budgetBarHeight;
          ctx.fillStyle = BUDGET_COLOR;
          ctx.fillRect(budgetX, budgetBarY, barWidth, budgetBarHeight);
        }

        // Draw the category label below the bars on x-axis
        var labelX    = groupX + groupWidth / 2;
        var labelMaxW = groupWidth - 4;
        ctx.fillStyle  = '#555';
        ctx.textAlign  = 'center';
        ctx.textBaseline = 'top';

        // Truncate label if it overflows
        var fullLabel = item.label;
        var measured  = ctx.measureText(fullLabel).width;
        if (measured > labelMaxW) {
          while (fullLabel.length > 1 && ctx.measureText(fullLabel + '…').width > labelMaxW) {
            fullLabel = fullLabel.slice(0, -1);
          }
          fullLabel = fullLabel + '…';
        }
        ctx.fillText(fullLabel, labelX, chartBottom + 4);
      }
      ctx.restore();

      // Draw legend for Spent / Budget at the bottom
      var legendY     = height - legendHeight + 4;
      var swatchSize  = 10;
      var legendGap   = 8;
      var legendItemW = 80;
      var legendStartX = chartLeft;

      ctx.save();
      ctx.font         = '11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign    = 'left';

      // Spent legend
      ctx.fillStyle = SPENT_COLOR;
      ctx.fillRect(legendStartX, legendY + (legendHeight - swatchSize) / 2, swatchSize, swatchSize);
      ctx.fillStyle = '#555';
      ctx.fillText('Spent', legendStartX + swatchSize + legendGap, legendY + legendHeight / 2);

      // Budget legend
      ctx.fillStyle = BUDGET_COLOR;
      ctx.fillRect(legendStartX + legendItemW, legendY + (legendHeight - swatchSize) / 2, swatchSize, swatchSize);
      ctx.fillStyle = '#555';
      ctx.fillText('Budget', legendStartX + legendItemW + swatchSize + legendGap, legendY + legendHeight / 2);

      ctx.restore();
    }
  };

  /* ============================================================
     APP CONTROLLER
     Bootstrap entry point. Wires all modules together.
     Requirements: 7.1, 7.2, 7.3, 7.4, 7.5
     ============================================================ */
  var AppController = {

    /**
     * Bootstrap the application.
     * Called on DOMContentLoaded.
     *
     * Sequence:
     *   1. Load all persisted data from localStorage via DataManager
     *   2. Apply data-theme to <html> immediately (FOUC prevention — Req 7.4)
     *   3. Seed service layer (CategoryService, ExpenseService, BudgetService)
     *   4. Set AppState to current calendar month
     *   5. Wire UI event listeners and render initial view
     *
     * The entire sequence is wrapped in try/catch; any uncaught error
     * reveals the #error-boundary fallback without crashing the page.
     */
    init: function () {
      try {
        // 1. Load persisted data from localStorage
        var stored = DataManager.loadAll();

        // 2. Apply stored theme to <html> before first render (prevents FOUC).
        //    The inline <script> in <head> already did this for the very first
        //    paint; calling _applyTheme here keeps AppState.theme in sync and
        //    refreshes aria-pressed on the toggle button (Req 7.4).
        AppController._applyTheme(stored.theme);

        // 3. Seed service layer with data loaded from localStorage (Req 6.2)
        CategoryService.seed(stored.categories);
        ExpenseService.seed(stored.expenses);
        BudgetService.seed(stored.budgets);

        // 4. Set active month to the current calendar month (Req 5.4)
        var now = new Date();
        AppState.activeYear  = now.getFullYear();
        AppState.activeMonth = now.getMonth() + 1; // 1–12

        // 5. Initialise UI: wire event listeners and render initial view
        UIRenderer.init();

      } catch (err) {
        // Any uncaught load error shows a static fallback — never crash (Req 9.1)
        AppController._showErrorBoundary(err);
      }
    },

    /**
     * Resolve and apply a theme to the <html> element.
     *
     * - If `theme` is 'light' or 'dark', apply it directly.
     * - Otherwise fall back to the OS/browser prefers-color-scheme media query
     *   and default to 'light' when the API is unavailable (Req 7.5).
     *
     * Also updates AppState.theme and syncs the aria-pressed attribute on
     * the theme toggle button so screen readers reflect the current state.
     *
     * @param {string|null} theme  'light' | 'dark' | null
     */
    _applyTheme: function (theme) {
      var resolved;

      if (theme === 'light' || theme === 'dark') {
        // Stored preference takes priority (Req 7.4)
        resolved = theme;
      } else {
        // No stored preference — honour OS colour scheme (Req 7.5)
        resolved = (window.matchMedia &&
                    window.matchMedia('(prefers-color-scheme: dark)').matches)
                   ? 'dark' : 'light';
      }

      // Apply to <html> so CSS custom properties activate immediately
      document.documentElement.setAttribute('data-theme', resolved);

      // Keep in-memory state in sync
      AppState.theme = resolved;

      // Sync aria-pressed on the toggle button for accessibility (Req 8.4)
      var toggleBtn = document.getElementById('theme-toggle');
      if (toggleBtn) {
        toggleBtn.setAttribute('aria-pressed', resolved === 'dark' ? 'true' : 'false');
      }
    },

    /**
     * Toggle between light and dark themes.
     *
     * Flips the current theme, applies it to <html>, and persists
     * the preference via DataManager.saveTheme() (Req 7.2, 7.3).
     * A StorageError during save shows a non-blocking notification
     * but does NOT revert the visual change (Req 6.3).
     */
    toggleTheme: function () {
      // Flip current theme (Req 7.2)
      var next = AppState.theme === 'dark' ? 'light' : 'dark';

      // Apply CSS and update AppState + aria-pressed
      AppController._applyTheme(next);

      // Persist preference (Req 7.3); surface StorageError as a toast
      try {
        DataManager.saveTheme(next);
      } catch (err) {
        UIRenderer.showNotification(
          'Theme preference could not be saved: ' + err.message,
          'warning'
        );
      }
    },

    /**
     * Show the static error boundary and hide the main content.
     * Used when an uncaught error occurs during bootstrap.
     *
     * @param {Error|*} err  the error that was caught
     */
    _showErrorBoundary: function (err) {
      // Reveal the error boundary element
      var boundary = document.getElementById('error-boundary');
      if (boundary) {
        boundary.removeAttribute('hidden');
        // If the error carries a message, surface it in the fallback UI
        var msg = boundary.querySelector('p');
        if (msg) {
          if (err && err.message) {
            msg.textContent = 'Something went wrong: ' + err.message +
                              '. Please refresh the page.';
          } else {
            msg.textContent = 'Something went wrong while loading the app. ' +
                              'Please refresh the page.';
          }
        }
      }

      // Hide main content so the boundary is the user's focus
      var main = document.getElementById('main-content');
      if (main) {
        main.setAttribute('hidden', '');
      }
    }
  };

  /* ============================================================
     BOOTSTRAP — DOMContentLoaded
     Wire the theme toggle button and kick off AppController.init().
     Theme is already applied to <html> by the inline <script> in
     <head> for zero-flash first paint; this wiring keeps the button
     functional and syncs in-memory state.
     ============================================================ */
  document.addEventListener('DOMContentLoaded', function () {
    // Wire theme toggle button (Req 7.1, 7.2, 7.3)
    var themeToggle = document.getElementById('theme-toggle');
    if (themeToggle) {
      themeToggle.addEventListener('click', function () {
        AppController.toggleTheme();
      });
    }

    // Full application bootstrap (seeding, state init, UI wiring)
    AppController.init();
  });

  /* ============================================================
     EXPOSE TO TESTS (optional — only in non-production)
     Property-based tests (fast-check) import these via a
     <script> tag in the test runner HTML file.
     ============================================================ */
  if (typeof window !== 'undefined') {
    window.__EBV__ = {
      // Error classes
      ValidationError:  ValidationError,
      DuplicateError:   DuplicateError,
      HasExpensesError: HasExpensesError,
      NotFoundError:    NotFoundError,
      StorageError:     StorageError,
      // Services
      DataManager:      DataManager,
      ExpenseService:   ExpenseService,
      BudgetService:    BudgetService,
      CategoryService:  CategoryService,
      UIRenderer:       UIRenderer,
      ChartRenderer:    ChartRenderer,
      AppController:    AppController,
      // State
      AppState:         AppState,
      STORAGE_KEYS:     STORAGE_KEYS,
      DEFAULT_CATEGORIES: DEFAULT_CATEGORIES,
      CHART_COLORS:     CHART_COLORS
    };
  }

}());
