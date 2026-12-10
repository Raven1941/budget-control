import { createContext, useContext, useState, type ReactNode } from 'react'
import type { Lang } from './types'

const en = {
  appName: 'Family Budget',
  nav_home: 'Home', nav_activity: 'Activity', nav_budgets: 'Budgets', nav_credit: 'Credit', nav_more: 'More', nav_add: 'Add',
  leftInBudget: 'Left in budget', spent: 'Spent', income: 'Income', perDay: 'about {x} per day', daysLeft: '{n} days left',
  overBy: 'Over by {x}', needsReview: '{n} to review', review: 'Review', budgetByCategory: 'Budget by category',
  recent: 'Recent transactions', seeAll: 'See all', of: 'of', noBudget: 'No budget set',
  creditAndDebts: 'Credit and debts', totalOwed: 'Total owed', dueThisMonth: 'Due this month', interestThisMonth: 'Interest this month',
  availableCredit: 'Available credit', cashAfterPayments: 'Cash after payments due', cash: 'Cash in bank',
  usedOfLimit: '{p}% of {x} used', paymentsMade: '{a} of {b} payments made', due: 'Due {d}', paid: 'Paid', nextPayment: 'Next payment',
  rate: 'Rate', balance: 'Balance', addAccount: 'Add account or credit', creditRule: 'Purchases on credit count in the budget on the day you buy. Payments reduce the debt and are not counted again.',
  transactions: 'Transactions', search: 'Search', searchPh: 'Merchant or amount', all: 'All', toReview: 'To review', credit: 'Credit', incomeF: 'Income',
  confirm: 'Confirm', edit: 'Edit', delete: 'Delete', save: 'Save', cancel: 'Cancel', change: 'Change',
  newTransaction: 'New transaction', expense: 'Expense', debtPayment: 'Debt payment', amount: 'Amount', merchant: 'Merchant or note',
  category: 'Category', date: 'Date', paidWith: 'Paid with', payFrom: 'Pay from', payTo: 'Pay to (credit account)', depositTo: 'Deposit to', fxRate: 'Rate to CAD', member: 'Who',
  alwaysCategory: 'Always put "{m}" in this category', budgets: 'Budgets', monthlyLimit: 'Monthly limit', copyLastMonth: 'Copy last month',
  settings: 'Settings', language: 'Language', signOut: 'Sign out', demoMode: 'Demo mode: sample data saved only in this browser.', resetDemo: 'Reset demo data',
  signIn: 'Sign in', email: 'Email', sendLink: 'Send sign-in link', linkSent: 'Check your email for the sign-in link.', password: 'Password',
  createAccount: 'Create account', haveAccount: 'I have an account', newHere: 'New here? Create account', byPassword: 'Password', byCode: 'Email code',
  sendCode: 'Send 6-digit code', codeSent: 'We emailed you a 6-digit code (and a link). Type the code here.', code: '6-digit code', verify: 'Sign in with code', passwordMin: 'At least 8 characters', errInvalid: 'Wrong email or password. If you first signed in with an email link, this account has no password yet: sign in with the email code tab, then set a password in More.', errExists: 'This email already has an account. Tap "I have an account" and sign in.', errRate: 'Too many emails sent. Wait about an hour, or ask the owner to create your account in Supabase.', setPassword: 'Set or change password', passwordSaved: 'Password saved.',
  checkEmailConfirm: 'Account created. If Supabase asks to confirm the email, open the link, then sign in here.',
  createHousehold: 'Create your family budget', householdName: 'Family name', yourName: 'Your name', create: 'Create',
  accountName: 'Account name', accountType: 'Type', last4: 'Last 4 digits', currency: 'Currency', creditLimit: 'Credit limit', interestRate: 'Interest rate %',
  paymentDay: 'Payment day of month', minPayment: 'Monthly payment', installments: 'Number of payments', owedNow: 'Amount owed now', openingBalance: 'Balance now',
  k_chequing: 'Chequing', k_savings: 'Savings', k_cash: 'Cash', k_credit_card: 'Credit card', k_line_of_credit: 'Line of credit', k_loan: 'Loan', k_financing: 'Store financing',
  s_manual: 'Manual', s_cibc_email: 'CIBC alert', s_receipt: 'Receipt scan', s_pdf: 'PDF invoice', s_csv: 'CSV import',
  required: 'Please fill in this field', saved: 'Saved', error: 'Something went wrong: {e}', month: 'Month', members: 'Family members', accounts: 'Accounts',
  overLimitWarn: 'Over 75% of limit used', promoEnds: '0% promo ends {d}',
  appearance: 'Appearance', themeAuto: 'Auto', themeLight: 'Light', themeDark: 'Dark', hello: 'Hello, {n}',
  spendingByCategory: 'Spending by category', last6Months: 'Last 6 months', expenses: 'Expenses', exportCsv: 'Export CSV',
  filters: 'Filters', anyCategory: 'All categories', anyAccount: 'All accounts', anyMember: 'Everyone', thisMonthOnly: 'This month only',
  shown: '{n} shown', outTotal: 'Out {x}', inTotal: 'In {x}', noResults: 'Nothing found', noTxYet: 'No transactions yet. Tap + to add the first one.',
  scan: 'Scan', soon: 'soon', addToHome: 'Tip: on iPhone tap Share, then "Add to Home Screen" to open this like an app.', general: 'General', data: 'Data',
  vsLastMonth: '{x} vs last month', topCategory: 'Top category',
  nav_bills: 'Bills', bills: 'Bills and recurring', upcoming: 'Upcoming', next30: 'Next 30 days', recurringList: 'Recurring payments',
  addRecurring: 'Add recurring payment', name: 'Name', frequency: 'How often', firstDate: 'Next date', markPaid: 'Paid', skip: 'Skip',
  f_weekly: 'Weekly', f_biweekly: 'Every 2 weeks', f_monthly: 'Monthly', f_quarterly: 'Every 3 months', f_yearly: 'Yearly',
  overdue: 'Overdue', today: 'Today', tomorrow: 'Tomorrow', inDays: 'in {n} days', perMonth: '{x} / month', paused: 'Paused', pause: 'Pause', resume: 'Resume',
  billsDue: 'Bills due (30 days)', incomeExpected: 'Income expected', noRecurring: 'No recurring payments yet. Add rent, salary, phone, subscriptions.',
  needsMigration: 'Recurring payments need a one-time database update. In Supabase open SQL Editor, paste the file supabase/migrations/0002_recurring.sql and press Run.',
  creditPayment: 'Credit payment', recordedPaid: 'Recorded {n}', upcomingBills: 'Upcoming bills', fromRecurring: 'Make it recurring',
  family: 'Family', inviteMember: 'Invite family member', inviteHow: 'Send this code or link. When they sign in and enter it, you approve them here.',
  inviteCode: 'Invite code', copyLink: 'Copy link', copied: 'Copied', share: 'Share', revoke: 'Cancel invite', validUntil: 'Valid until {d}',
  onlyEmail: 'Only for this email (optional)', role_owner: 'Owner', role_member: 'Can edit', role_viewer: 'View only', access: 'Access',
  joinRequests: 'Waiting for your approval', approve: 'Approve', decline: 'Decline', remove: 'Remove', wantsToJoin: '{n} wants to join',
  newFamily: 'New family', joinFamily: 'Join with code', join: 'Send request', joinHint: 'Ask the family owner for an invite code.',
  waitingApproval: 'Request sent. The family owner needs to approve you.', checkAgain: 'Check again', declined: 'The owner declined this request. Ask for a new code.',
  needsMigration3: 'Family invites need a one-time database update: run supabase/migrations/0003_family_invites.sql in Supabase SQL Editor.',
  shareText: 'Join our family budget. Open the link, sign in, and enter code {c}', you: 'you', confirmRemove: 'Remove {n} from the family?',
  byInvite: 'Invite', joinNow: 'Join the family', inviteFormHint: 'Got an invite link? Enter your name, email and a new password. No email confirmation needed: the family owner approves you and you are in.', errAccountExists: 'This email already has an account with a password. Sign in on the Password tab, then enter the invite code.', errJoinSetup: 'Joining by link is not set up yet. Ask the family owner to finish the one-time setup.', errJoinFields: 'Fill in your name, a valid email and the invite code.',
  errCodeInvalid: 'This invite code is not valid, expired or already used. Ask the family owner for a new code.', errCodeEmail: 'This invite was made for a different email address. Sign in with that email, or ask for a new code without an email.', errNameNeeded: 'Enter your name.', joinOther: 'Join another family', joinOtherHint: 'Created your own family by mistake? Enter the invite code from the family you want to join. After the owner approves, the app switches to that family.', approvedReload: 'Approved! Opening your family…', waitingAuto: 'This page checks by itself every few seconds.',
  deleteAccount: 'Delete account', confirmDeleteAccount: 'Delete “{n}”? Its recurring bills are deleted too. This cannot be undone.', accountHasTx: 'This account has transactions, so it can’t be deleted. Delete or move those transactions first, or tap Hide account to keep the history.',
  editAccount: 'Edit account', balanceAsOf: 'Balance date', institutionL: 'Bank or store', promoEndL: '0% promo ends', hideAccount: 'Hide account', showAccount: 'Show again', hiddenAccounts: 'Hidden accounts', balanceHint: 'Amount on the balance date. Transactions after that date are added on top.',
  categoriesT: 'Categories', newCategory: 'New category', editCategory: 'Edit category', nameEn: 'Name in English', nameRu: 'Name in Russian', picture: 'Picture', emojiTab: 'Emoji', photoTab: 'Photo', uploadPhoto: 'Choose photo', takeCatPhoto: 'Take photo', removePhoto: 'Remove photo', colour: 'Colour', autoPick: 'Auto', hideCategory: 'Hide category', showCategory: 'Show again', hiddenCats: 'Hidden', hiddenHint: 'Hidden categories keep their history but are not offered for new entries.', needsMigration5: 'Pictures and emoji need a one-time database update: run supabase/migrations/0005_category_pictures.sql in Supabase SQL Editor.', nameNeeded: 'Enter a name', ownEmoji: 'Or type any emoji', catSaved: 'Category saved',
  receipts: 'Receipts', scanReceipt: 'Scan receipt', takePhoto: 'Take photo', choosePhoto: 'Choose photo or PDF', scanHint: 'Photo of a receipt, or a PDF bill. The AI reads the store, date, total and items; you check before saving.',
  uploading: 'Uploading…', reading: 'Reading the receipt…', checkFields: 'Check and fix anything that looks wrong', store: 'Store', address: 'Address', time: 'Time',
  total: 'Total', tax: 'Tax', subtotal: 'Subtotal', payment: 'Payment', items: 'Items ({n})', note: 'Note', linkTo: 'Link to existing transaction', createExpense: 'Add as new expense',
  receiptOnly: 'Save receipt only', saveReceipt: 'Save receipt', scanAnother: 'Scan another', savedReceipt: 'Receipt saved', openOriginal: 'Open original', linked: 'Linked',
  noReceipts: 'No receipts yet. Tap Scan to add the first one.', searchReceipts: 'Store, item, amount or date', errNoKey: 'AI reading is not set up yet (Gemini key missing). Fill in the fields by hand.',
  errQuota: 'The free AI limit is reached for now. Try again in a minute, or fill in by hand.', errScan: 'Could not read this receipt. Fill in the fields by hand.', errBadKey: 'Google rejected the Gemini key. Check GEMINI_API_KEY in Supabase secrets (it starts with AIza).', errNotDeployed: 'The scan-receipt function is not deployed in Supabase yet. Fill in by hand.',
  needsMigration4: 'Receipts need a one-time database update: run supabase/migrations/0004_receipts.sql in Supabase SQL Editor.', confirmDelete: 'Delete this receipt?', invoice: 'Invoice', retry: 'Try again',
  split: 'Split', splitBill: 'Split into categories', splitHint: 'One bill, several categories. Give each part its own category and amount.', addPart: 'Add category',
  leftToAssign: '{x} left to assign', overAssigned: '{x} more than the total', allAssigned: 'All {x} assigned', putRest: 'Put the rest here', removePart: 'Remove', rest: 'rest',
  unsplit: 'One category', splitCats: 'Split · {n} categories', splitFromItems: '✨ Split suggested from the receipt items. Check the amounts.',
  split_category: 'Choose a category for every part.', split_amount: 'Every part needs an amount above zero.', split_sum: 'The parts must add up to the total ({x} left).', enterTotalFirst: 'Enter the total first',
  saving: 'Saving…', offlineNow: 'Offline. You can keep adding entries: they are saved on this phone.', pendingSync: '{n} change(s) waiting to sync',
  syncingNow: 'Syncing {n} change(s)…', syncNow: 'Sync now', syncFailed: 'Not saved on the server: {e}', dismiss: 'Dismiss', lastSynced: 'Data from {x}',
  needsMigration7: 'Split expenses need a one-time database update: run supabase/migrations/0007_transaction_splits.sql in Supabase SQL Editor.',
}
type Dict = typeof en
const ru: Dict = {
  appName: 'Семейный бюджет',
  nav_home: 'Главная', nav_activity: 'Операции', nav_budgets: 'Бюджеты', nav_credit: 'Кредиты', nav_more: 'Ещё', nav_add: 'Добавить',
  leftInBudget: 'Осталось в бюджете', spent: 'Потрачено', income: 'Доход', perDay: 'около {x} в день', daysLeft: 'осталось дней: {n}',
  overBy: 'Перерасход {x}', needsReview: 'На проверку: {n}', review: 'Проверить', budgetByCategory: 'Бюджет по категориям',
  recent: 'Последние операции', seeAll: 'Все', of: 'из', noBudget: 'Бюджет не задан',
  creditAndDebts: 'Кредиты и долги', totalOwed: 'Всего долг', dueThisMonth: 'К оплате в этом месяце', interestThisMonth: 'Проценты за месяц',
  availableCredit: 'Доступный кредит', cashAfterPayments: 'Деньги после платежей', cash: 'Деньги на счетах',
  usedOfLimit: 'Использовано {p}% из {x}', paymentsMade: 'Оплачено {a} из {b} платежей', due: 'Срок {d}', paid: 'Оплачено', nextPayment: 'Следующий платёж',
  rate: 'Ставка', balance: 'Баланс', addAccount: 'Добавить счёт или кредит', creditRule: 'Покупки в кредит учитываются в бюджете в день покупки. Платежи уменьшают долг и повторно не учитываются.',
  transactions: 'Операции', search: 'Поиск', searchPh: 'Магазин или сумма', all: 'Все', toReview: 'Проверить', credit: 'Кредит', incomeF: 'Доход',
  confirm: 'Подтвердить', edit: 'Изменить', delete: 'Удалить', save: 'Сохранить', cancel: 'Отмена', change: 'Изменить',
  newTransaction: 'Новая операция', expense: 'Расход', debtPayment: 'Платёж по долгу', amount: 'Сумма', merchant: 'Магазин или заметка',
  category: 'Категория', date: 'Дата', paidWith: 'Чем оплачено', payFrom: 'Списать с', payTo: 'Погасить (кредитный счёт)', depositTo: 'Зачислить на', fxRate: 'Курс к CAD', member: 'Кто',
  alwaysCategory: 'Всегда относить «{m}» к этой категории', budgets: 'Бюджеты', monthlyLimit: 'Лимит на месяц', copyLastMonth: 'Скопировать прошлый месяц',
  settings: 'Настройки', language: 'Язык', signOut: 'Выйти', demoMode: 'Демо-режим: пример данных хранится только в этом браузере.', resetDemo: 'Сбросить демо-данные',
  signIn: 'Вход', email: 'Эл. почта', sendLink: 'Отправить ссылку для входа', linkSent: 'Проверьте почту: мы отправили ссылку для входа.', password: 'Пароль',
  createAccount: 'Создать аккаунт', haveAccount: 'У меня есть аккаунт', newHere: 'Впервые? Создать аккаунт', byPassword: 'Пароль', byCode: 'Код на почту',
  sendCode: 'Отправить 6-значный код', codeSent: 'Мы отправили 6-значный код (и ссылку). Введите код здесь.', code: '6-значный код', verify: 'Войти с кодом', passwordMin: 'Не менее 8 символов', errInvalid: 'Неверная почта или пароль. Если вы раньше входили по ссылке, у аккаунта ещё нет пароля: войдите через вкладку «Код на почту» и задайте пароль в разделе «Ещё».', errExists: 'Для этой почты уже есть аккаунт. Нажмите «У меня есть аккаунт» и войдите.', errRate: 'Слишком много писем. Подождите около часа или попросите владельца создать аккаунт в Supabase.', setPassword: 'Задать или сменить пароль', passwordSaved: 'Пароль сохранён.',
  checkEmailConfirm: 'Аккаунт создан. Если Supabase просит подтвердить почту, откройте ссылку и войдите здесь.',
  createHousehold: 'Создайте семейный бюджет', householdName: 'Название семьи', yourName: 'Ваше имя', create: 'Создать',
  accountName: 'Название счёта', accountType: 'Тип', last4: 'Последние 4 цифры', currency: 'Валюта', creditLimit: 'Кредитный лимит', interestRate: 'Процентная ставка %',
  paymentDay: 'День платежа', minPayment: 'Ежемесячный платёж', installments: 'Количество платежей', owedNow: 'Текущий долг', openingBalance: 'Текущий баланс',
  k_chequing: 'Текущий счёт', k_savings: 'Сберегательный', k_cash: 'Наличные', k_credit_card: 'Кредитная карта', k_line_of_credit: 'Кредитная линия', k_loan: 'Кредит', k_financing: 'Рассрочка',
  s_manual: 'Вручную', s_cibc_email: 'Уведомление CIBC', s_receipt: 'Скан чека', s_pdf: 'PDF-счёт', s_csv: 'Импорт CSV',
  required: 'Заполните это поле', saved: 'Сохранено', error: 'Ошибка: {e}', month: 'Месяц', members: 'Члены семьи', accounts: 'Счета',
  overLimitWarn: 'Использовано более 75% лимита', promoEnds: 'Льготный период до {d}',
  appearance: 'Оформление', themeAuto: 'Авто', themeLight: 'Светлая', themeDark: 'Тёмная', hello: 'Привет, {n}',
  spendingByCategory: 'Расходы по категориям', last6Months: 'Последние 6 месяцев', expenses: 'Расходы', exportCsv: 'Экспорт CSV',
  filters: 'Фильтры', anyCategory: 'Все категории', anyAccount: 'Все счета', anyMember: 'Все', thisMonthOnly: 'Только этот месяц',
  shown: 'Показано: {n}', outTotal: 'Расход {x}', inTotal: 'Доход {x}', noResults: 'Ничего не найдено', noTxYet: 'Операций пока нет. Нажмите +, чтобы добавить первую.',
  scan: 'Скан', soon: 'скоро', addToHome: 'Совет: на iPhone нажмите «Поделиться», затем «На экран „Домой“», чтобы открывать как приложение.', general: 'Общие', data: 'Данные',
  vsLastMonth: '{x} к прошлому месяцу', topCategory: 'Главная категория',
  nav_bills: 'Счета', bills: 'Счета и регулярные платежи', upcoming: 'Ближайшие', next30: 'Следующие 30 дней', recurringList: 'Регулярные платежи',
  addRecurring: 'Добавить регулярный платёж', name: 'Название', frequency: 'Как часто', firstDate: 'Следующая дата', markPaid: 'Оплачено', skip: 'Пропустить',
  f_weekly: 'Каждую неделю', f_biweekly: 'Каждые 2 недели', f_monthly: 'Каждый месяц', f_quarterly: 'Каждые 3 месяца', f_yearly: 'Каждый год',
  overdue: 'Просрочено', today: 'Сегодня', tomorrow: 'Завтра', inDays: 'через {n} дн.', perMonth: '{x} / мес.', paused: 'Пауза', pause: 'Приостановить', resume: 'Возобновить',
  billsDue: 'К оплате (30 дней)', incomeExpected: 'Ожидаемый доход', noRecurring: 'Регулярных платежей пока нет. Добавьте аренду, зарплату, телефон, подписки.',
  needsMigration: 'Для регулярных платежей нужно один раз обновить базу. В Supabase откройте SQL Editor, вставьте файл supabase/migrations/0002_recurring.sql и нажмите Run.',
  creditPayment: 'Платёж по кредиту', recordedPaid: 'Записано: {n}', upcomingBills: 'Ближайшие счета', fromRecurring: 'Сделать регулярным',
  family: 'Семья', inviteMember: 'Пригласить члена семьи', inviteHow: 'Отправьте этот код или ссылку. Когда человек войдёт и введёт код, вы подтвердите его здесь.',
  inviteCode: 'Код приглашения', copyLink: 'Копировать ссылку', copied: 'Скопировано', share: 'Поделиться', revoke: 'Отменить приглашение', validUntil: 'Действует до {d}',
  onlyEmail: 'Только для этой почты (необязательно)', role_owner: 'Владелец', role_member: 'Может изменять', role_viewer: 'Только просмотр', access: 'Доступ',
  joinRequests: 'Ждут вашего подтверждения', approve: 'Принять', decline: 'Отклонить', remove: 'Удалить', wantsToJoin: '{n} хочет присоединиться',
  newFamily: 'Новая семья', joinFamily: 'Войти по коду', join: 'Отправить запрос', joinHint: 'Попросите у владельца семьи код приглашения.',
  waitingApproval: 'Запрос отправлен. Владелец семьи должен вас подтвердить.', checkAgain: 'Проверить снова', declined: 'Владелец отклонил запрос. Попросите новый код.',
  needsMigration3: 'Для приглашений нужно один раз обновить базу: выполните supabase/migrations/0003_family_invites.sql в Supabase SQL Editor.',
  shareText: 'Присоединяйся к нашему семейному бюджету. Открой ссылку, войди и введи код {c}', you: 'вы', confirmRemove: 'Удалить {n} из семьи?',
  byInvite: 'Приглашение', joinNow: 'Вступить в семью', inviteFormHint: 'Есть ссылка-приглашение? Введите имя, email и новый пароль. Подтверждать почту не нужно: владелец семьи одобрит вас, и вы внутри.', errAccountExists: 'У этого email уже есть аккаунт с паролем. Войдите на вкладке «Пароль» и введите код приглашения.', errJoinSetup: 'Вход по приглашению ещё не настроен. Попросите владельца семьи завершить разовую настройку.', errJoinFields: 'Введите имя, правильный email и код приглашения.',
  errCodeInvalid: 'Код приглашения неверный, просрочен или уже использован. Попросите владельца семьи новый код.', errCodeEmail: 'Это приглашение создано для другого email. Войдите с тем email или попросите новый код без email.', errNameNeeded: 'Введите ваше имя.', joinOther: 'Присоединиться к другой семье', joinOtherHint: 'Случайно создали свою семью? Введите код приглашения от нужной семьи. После одобрения владельцем приложение переключится на неё.', approvedReload: 'Одобрено! Открываем вашу семью…', waitingAuto: 'Страница проверяет сама каждые несколько секунд.',
  deleteAccount: 'Удалить счёт', confirmDeleteAccount: 'Удалить «{n}»? Его регулярные платежи тоже удалятся. Это нельзя отменить.', accountHasTx: 'По этому счёту есть операции, поэтому его нельзя удалить. Сначала удалите или перенесите операции, или нажмите «Скрыть счёт», чтобы сохранить историю.',
  editAccount: 'Изменить счёт', balanceAsOf: 'Дата баланса', institutionL: 'Банк или магазин', promoEndL: 'Льготный период до', hideAccount: 'Скрыть счёт', showAccount: 'Показать снова', hiddenAccounts: 'Скрытые счета', balanceHint: 'Сумма на дату баланса. Операции после этой даты добавляются сверху.',
  categoriesT: 'Категории', newCategory: 'Новая категория', editCategory: 'Изменить категорию', nameEn: 'Название на английском', nameRu: 'Название на русском', picture: 'Картинка', emojiTab: 'Эмодзи', photoTab: 'Фото', uploadPhoto: 'Выбрать фото', takeCatPhoto: 'Сфотографировать', removePhoto: 'Убрать фото', colour: 'Цвет', autoPick: 'Авто', hideCategory: 'Скрыть категорию', showCategory: 'Показать снова', hiddenCats: 'Скрытые', hiddenHint: 'Скрытые категории сохраняют историю, но не предлагаются для новых записей.', needsMigration5: 'Для картинок и эмодзи нужно один раз обновить базу: выполните supabase/migrations/0005_category_pictures.sql в Supabase SQL Editor.', nameNeeded: 'Введите название', ownEmoji: 'Или введите любой эмодзи', catSaved: 'Категория сохранена',
  receipts: 'Чеки', scanReceipt: 'Сканировать чек', takePhoto: 'Сфотографировать', choosePhoto: 'Выбрать фото или PDF', scanHint: 'Фото чека или PDF-счёт. ИИ прочитает магазин, дату, сумму и товары; вы проверите перед сохранением.',
  uploading: 'Загрузка…', reading: 'Читаю чек…', checkFields: 'Проверьте и исправьте, если что-то не так', store: 'Магазин', address: 'Адрес', time: 'Время',
  total: 'Итого', tax: 'Налог', subtotal: 'Подытог', payment: 'Оплата', items: 'Товары ({n})', note: 'Заметка', linkTo: 'Привязать к существующей операции', createExpense: 'Добавить как новый расход',
  receiptOnly: 'Сохранить только чек', saveReceipt: 'Сохранить чек', scanAnother: 'Сканировать ещё', savedReceipt: 'Чек сохранён', openOriginal: 'Открыть оригинал', linked: 'Привязан',
  noReceipts: 'Чеков пока нет. Нажмите «Скан», чтобы добавить первый.', searchReceipts: 'Магазин, товар, сумма или дата', errNoKey: 'Чтение ИИ ещё не настроено (нет ключа Gemini). Заполните поля вручную.',
  errQuota: 'Бесплатный лимит ИИ пока исчерпан. Попробуйте через минуту или заполните вручную.', errScan: 'Не удалось прочитать чек. Заполните поля вручную.', errBadKey: 'Google не принял ключ Gemini. Проверьте GEMINI_API_KEY в секретах Supabase (начинается с AIza).', errNotDeployed: 'Функция scan-receipt ещё не установлена в Supabase. Заполните вручную.',
  needsMigration4: 'Для чеков нужно один раз обновить базу: выполните supabase/migrations/0004_receipts.sql в Supabase SQL Editor.', confirmDelete: 'Удалить этот чек?', invoice: 'Счёт', retry: 'Повторить',
  split: 'Разделить', splitBill: 'Разделить по категориям', splitHint: 'Один чек, несколько категорий. Укажите для каждой части категорию и сумму.', addPart: 'Добавить категорию',
  leftToAssign: 'Осталось распределить {x}', overAssigned: 'На {x} больше суммы', allAssigned: 'Распределено всё: {x}', putRest: 'Сюда остаток', removePart: 'Убрать', rest: 'остаток',
  unsplit: 'Одна категория', splitCats: 'Разделено · категорий: {n}', splitFromItems: '✨ Разделение предложено по товарам из чека. Проверьте суммы.',
  split_category: 'Выберите категорию для каждой части.', split_amount: 'У каждой части сумма должна быть больше нуля.', split_sum: 'Части должны в сумме дать итог (осталось {x}).', enterTotalFirst: 'Сначала введите сумму',
  saving: 'Сохранение…', offlineNow: 'Нет интернета. Можно продолжать вносить записи: они сохраняются на телефоне.', pendingSync: 'Ждут отправки: {n}',
  syncingNow: 'Отправка изменений: {n}…', syncNow: 'Отправить', syncFailed: 'Не сохранено на сервере: {e}', dismiss: 'Скрыть', lastSynced: 'Данные от {x}',
  needsMigration7: 'Для разделения расходов нужно один раз обновить базу: выполните supabase/migrations/0007_transaction_splits.sql в Supabase SQL Editor.',
}
export type TKey = keyof Dict
const dicts: Record<Lang, Dict> = { en, ru }

interface Ctx { lang: Lang; setLang: (l: Lang) => void; t: (k: TKey, vars?: Record<string, string | number>) => string }
const I18n = createContext<Ctx | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => (localStorage.getItem('lang') as Lang) || (navigator.language.startsWith('ru') ? 'ru' : 'en'))
  const setLang = (l: Lang) => { localStorage.setItem('lang', l); document.documentElement.lang = l; setLangState(l) }
  const t = (k: TKey, vars?: Record<string, string | number>) => {
    let s: string = dicts[lang][k] ?? en[k]
    if (vars) for (const [v, x] of Object.entries(vars)) s = s.replace(`{${v}}`, String(x))
    return s
  }
  return <I18n.Provider value={{ lang, setLang, t }}>{children}</I18n.Provider>
}

export function useI18n() {
  const c = useContext(I18n)
  if (!c) throw new Error('I18nProvider missing')
  return c
}

export const catName = (c: { name_en: string; name_ru: string } | undefined, lang: Lang) => (c ? (lang === 'ru' ? c.name_ru : c.name_en) : '—')
