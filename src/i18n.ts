import type { AppLanguage, BgThemeId, NavSection } from './types';

export interface Translations {
  nav: Record<NavSection, string>;
  header: {
    version: string;
    lan: string;
    worlds: string;
    play: string;
    launching: string;
    login: string;
    openMenu: string;
    toggleTheme: string;
  };
  home: {
    badge: string;
    heroTitle: string;
    heroSubtitle: string;
    selectVersion: string;
    selectLoader: string;
    downloadAppTitle: string;
    downloadAppDesc: string;
    downloadWin: string;
    downloadUnix: string;
    installedContent: string;
    packagesCount: string;
    viewCatalog: string;
    lanAndOnline: string;
    joinNetwork: string;
    walletBalance: string;
    topupCard: string;
    securityStatus: string;
    skinAndSecurity: string;
    newsTitle: string;
    guest: string;
    twoFaOn: string;
    protectedLabel: string;
    rankLabel: string;
    noRank: string;
  };
  catalog: {
    all: string;
    mod: string;
    modpack: string;
    resourcepack: string;
    shader: string;
    map: string;
    searchPlaceholder: string;
    allVersions: string;
    allLoaders: string;
    install: string;
    installed: string;
    details: string;
    downloadFile: string;
    downloads: string;
  };
  wallet: {
    title: string;
    subtitle: string;
    currentBalance: string;
    activeRank: string;
    noRank: string;
    topupTitle: string;
    cardPaymentOnly: string;
    cardHolder: string;
    copyCard: string;
    copied: string;
    step1Title: string;
    amountLabel: string;
    proceedToTopup: string;
    step2Title: string;
    uploadReceipt: string;
    commentLabel: string;
    commentPlaceholder: string;
    submitReceipt: string;
    awaitingAdmin: string;
    historyTitle: string;
    emptyHistory: string;
    statusSuccess: string;
    statusFailed: string;
    statusPending: string;
    ranksTitle: string;
    ranksSubtitle: string;
    buy: string;
    activeBadge: string;
  };
  account: {
    settingsTitle: string;
    languageLabel: string;
    bgThemeLabel: string;
    bgThemeLocked: string;
    saveSettings: string;
    saving: string;
    logout: string;
    playerUsername: string;
    selectedSkin: string;
    uploadSkin: string;
    resetSkin: string;
    ramLabel: string;
    interfaceTheme: string;
    darkModeDesc: string;
    lightModeDesc: string;
    switchBtn: string;
    securityTitle: string;
    enable2faTitle: string;
    enable2faDesc: string;
    telegram2faTitle: string;
    telegram2faDesc: string;
    linkTelegram2fa: string;
    verifyTotpTest: string;
  };
  friends: {
    addTitle: string;
    addBtn: string;
    listTitle: string;
    coopTitle: string;
    coopDesc: string;
    hostCoop: string;
    joinCoop: string;
    playNoLan: string;
  };
}

export const TRANSLATIONS: Record<AppLanguage, Translations> = {
  uz: {
    nav: {
      home: 'Bosh sahifa',
      catalog: 'Modlar va Katalog',
      versions: 'Versiyalar',
      servers: 'Serverlar va LAN',
      friends: 'Do‘stlar va Co-op',
      wallet: 'Balans va Ranklar',
      account: 'Hisob va Sozlamalar',
      admin: 'Admin panel',
    },
    header: {
      version: 'Versiya',
      lan: 'LAN',
      worlds: 'ta dunyo',
      play: 'O‘yinni boshlash',
      launching: 'Yuklanmoqda...',
      login: 'Kirish',
      openMenu: 'Menyuni ochish',
      toggleTheme: 'Mavzuni almashtirish',
    },
    home: {
      badge: 'O‘zbekcha Minecraft Launcher · SHA-256 Xavfsiz',
      heroTitle: 'Tezkor yuklash, original modlar va jonli 3D dunyolar',
      heroSubtitle: '1.21.11 dan 1.0 gacha istalgan versiyani tanlang, Modrinth modlarini o‘rnating va LAN siz do‘stlar bilan o‘ynang.',
      selectVersion: 'Versiya raqami',
      selectLoader: 'Yuklovchi (Loader)',
      downloadAppTitle: 'LenzyLauncher alohida dastur (Desktop App)',
      downloadAppDesc: 'Kompyuteringizda avtomatik Java tekshiruvi, modlarni yuklash va tanlangan versiyaga kirish uchun mustaqil ilovani yuklab oling.',
      downloadWin: 'Windows App (.bat)',
      downloadUnix: 'Linux / macOS (.sh)',
      installedContent: 'O‘rnatilgan mod va paketlar',
      packagesCount: 'ta paket',
      viewCatalog: 'Katalogni ochish →',
      lanAndOnline: 'LAN va Co-op dunyolar',
      joinNetwork: 'Serverlarga qo‘shilish →',
      walletBalance: 'Hamyon balansi',
      topupCard: 'Karta orqali to‘ldirish →',
      securityStatus: 'Xavfsizlik va Rank',
      skinAndSecurity: '3D Skin va 2FA sozlash →',
      newsTitle: 'Launcher yangiliklari va e’lonlar',
      guest: 'Mehmon',
      twoFaOn: '2FA Yoqilgan',
      protectedLabel: 'Himoyalangan',
      rankLabel: 'Rank',
      noRank: 'Oddiy',
    },
    catalog: {
      all: 'Barchasi',
      mod: 'Modlar',
      modpack: 'Mod papkalar',
      resourcepack: 'Tekstura paklar',
      shader: 'Shedrlar',
      map: 'Maplar',
      searchPlaceholder: 'Mod, shedr yoki map qidirish...',
      allVersions: 'Barcha versiyalar',
      allLoaders: 'Barcha loaderlar',
      install: 'O‘rnatish',
      installed: 'O‘rnatildi',
      details: 'Batafsil',
      downloadFile: 'Faylni yuklash',
      downloads: 'yuklash',
    },
    wallet: {
      title: 'Hamyon va Ranklar Do‘koni',
      subtitle: 'Balansni karta orqali to‘ldiring, chekni yuboring va 3 oylik VIP, Legend yoki Duke ranklarini faollashtiring.',
      currentBalance: 'Joriy balans',
      activeRank: 'Faol Rank (3 oylik)',
      noRank: 'Rank faol emas',
      topupTitle: 'Balansni karta orqali to‘ldirish',
      cardPaymentOnly: 'Faqat karta orqali to‘lov',
      cardHolder: 'Karta egasi',
      copyCard: 'Nusxalash',
      copied: 'Nusxalandi!',
      step1Title: '1-bosqich: Summani kiriting',
      amountLabel: 'Qancha pul kerak? (UZS so‘m)',
      proceedToTopup: 'Hisobni to‘ldirishga o‘tish',
      step2Title: '2-bosqich: Chek rasmi va izoh yuboring',
      uploadReceipt: 'Chek rasmini yuklash (PNG / JPG)',
      commentLabel: 'Izoh (ixtiyoriy)',
      commentPlaceholder: 'Masalan: Click orqali o‘tkazdim, niki: ...',
      submitReceipt: 'Chekni adminga yuborish',
      awaitingAdmin: 'So‘rov yuborildi! Admin javobini kuting — chek tekshirilgach balans to‘ldiriladi.',
      historyTitle: 'To‘ldirishlar tarixi',
      emptyHistory: 'Hozircha to‘ldirishlar tarixi bo‘sh.',
      statusSuccess: 'Muvaffaqiyatli',
      statusFailed: 'Muvaffaqiyatsiz',
      statusPending: 'Admin javobini kuting',
      ranksTitle: 'Ranklar va Kosmetika (3 oylik)',
      ranksSubtitle: 'Har bir rank 3 oy (90 kun) davomida ishlaydi va fon mavzularini ochadi',
      buy: 'Sotib olish',
      activeBadge: 'Faol',
    },
    account: {
      settingsTitle: 'Hisob va Launcher Sozlamalari',
      languageLabel: 'Launcher tili (O‘zbek / English / Русский)',
      bgThemeLabel: 'Fon ko‘rinishi (Rank egalari uchun)',
      bgThemeLocked: 'Ushbu fon mavzularini ochish uchun VIP, Legend yoki Duke rankini faollashtiring.',
      saveSettings: 'Sozlamalarni saqlash',
      saving: 'Saqlanmoqda...',
      logout: 'Hisobdan chiqish',
      playerUsername: 'O‘yinchi niki',
      selectedSkin: '3D Skin tanlash (Laby uslubida)',
      uploadSkin: 'Qurilmadan .png skin yuklash',
      resetSkin: 'Asliga qaytarish',
      ramLabel: 'O‘yin uchun RAM',
      interfaceTheme: 'Yorug‘ / Qorong‘u rejim',
      darkModeDesc: 'Qorong‘u shisha rejim (Dark Glass) faol',
      lightModeDesc: 'Yorug‘ shisha rejim (Light Glass) faol',
      switchBtn: 'Almashtirish',
      securityTitle: 'Xavfsizlik va 2FA himoyasi',
      enable2faTitle: 'Ikki bosqichli himoya (2FA)',
      enable2faDesc: 'Kirishda Authenticator, Gmail yoki Telegram Bot 6 xonali kodi so‘raladi.',
      telegram2faTitle: 'Telegram Bot orqali 2FA himoyasi',
      telegram2faDesc: 'Telegram hisobingizni ulang va har bir kirishda botdan 6 xonali kod oling.',
      linkTelegram2fa: 'Telegram Bot 2FA ni ulash',
      verifyTotpTest: '2FA kodini tekshirish',
    },
    friends: {
      addTitle: 'Yangi do‘st qo‘shish',
      addBtn: 'Do‘st qo‘shish',
      listTitle: 'Do‘stlar ro‘yxati',
      coopTitle: 'LAN tarmoqsiz birga o‘ynash (Online Co-op)',
      coopDesc: 'Do‘stlaringiz bilan bir xil Wi-Fi/LAN ga ulanmasdan ham umumiy Minecraft dunyosi yarating va kiring.',
      hostCoop: 'Co-op dunyo yaratish',
      joinCoop: 'Qo‘shilish va O‘ynash',
      playNoLan: 'LAN siz o‘ynash',
    },
  },

  en: {
    nav: {
      home: 'Home',
      catalog: 'Mods & Catalog',
      versions: 'Versions',
      servers: 'Servers & LAN',
      friends: 'Friends & Co-op',
      wallet: 'Balance & Ranks',
      account: 'Account & Settings',
      admin: 'Admin Panel',
    },
    header: {
      version: 'Version',
      lan: 'LAN',
      worlds: 'worlds',
      play: 'Launch Game',
      launching: 'Preparing...',
      login: 'Sign In',
      openMenu: 'Open Menu',
      toggleTheme: 'Toggle Theme',
    },
    home: {
      badge: 'LenzyLauncher · SHA-256 Verified',
      heroTitle: 'Fast downloads, original mods, and live 3D worlds',
      heroSubtitle: 'Pick any version from 1.21.11 down to 1.0, install Modrinth mods, and play Co-op with friends without LAN.',
      selectVersion: 'Version Number',
      selectLoader: 'Mod Loader',
      downloadAppTitle: 'LenzyLauncher Standalone Desktop App',
      downloadAppDesc: 'Download the standalone runner to auto-verify Java, fetch Mojang & Modrinth files, and launch directly.',
      downloadWin: 'Windows App (.bat)',
      downloadUnix: 'Linux / macOS (.sh)',
      installedContent: 'Installed Content',
      packagesCount: 'packages',
      viewCatalog: 'Browse catalog →',
      lanAndOnline: 'LAN & Co-op Worlds',
      joinNetwork: 'Join servers →',
      walletBalance: 'Wallet Balance',
      topupCard: 'Top up via Card →',
      securityStatus: 'Security & Rank',
      skinAndSecurity: '3D Skin & 2FA →',
      newsTitle: 'Launcher Updates & Announcements',
      guest: 'Guest',
      twoFaOn: '2FA Enabled',
      protectedLabel: 'Protected',
      rankLabel: 'Rank',
      noRank: 'Standard',
    },
    catalog: {
      all: 'All',
      mod: 'Mods',
      modpack: 'Modpacks',
      resourcepack: 'Resource Packs',
      shader: 'Shaders',
      map: 'Maps',
      searchPlaceholder: 'Search mods, shaders, or maps...',
      allVersions: 'All versions',
      allLoaders: 'All loaders',
      install: 'Install',
      installed: 'Installed',
      details: 'Details',
      downloadFile: 'Download File',
      downloads: 'downloads',
    },
    wallet: {
      title: 'Wallet & Ranks Store',
      subtitle: 'Top up your balance via bank card, upload receipt, and unlock 3-month VIP, Legend, or Duke ranks.',
      currentBalance: 'Current Balance',
      activeRank: 'Active Rank (3 Months)',
      noRank: 'No active rank',
      topupTitle: 'Card Top-Up',
      cardPaymentOnly: 'Card Payment Only',
      cardHolder: 'Cardholder',
      copyCard: 'Copy',
      copied: 'Copied!',
      step1Title: 'Step 1: Enter Amount',
      amountLabel: 'Amount needed (UZS)',
      proceedToTopup: 'Proceed to Top Up',
      step2Title: 'Step 2: Upload Receipt & Comment',
      uploadReceipt: 'Upload Receipt Screenshot (PNG / JPG)',
      commentLabel: 'Comment (optional)',
      commentPlaceholder: 'e.g. Transferred via Click, username: ...',
      submitReceipt: 'Send Receipt to Admin',
      awaitingAdmin: 'Request submitted! Please wait for Admin approval — your balance will update once verified.',
      historyTitle: 'Top-Up History',
      emptyHistory: 'No top-up history yet.',
      statusSuccess: 'Successful',
      statusFailed: 'Failed',
      statusPending: 'Awaiting Admin',
      ranksTitle: 'Ranks & Cosmetics (3 Months)',
      ranksSubtitle: 'Each rank lasts 3 months (90 days) and unlocks custom launcher background themes',
      buy: 'Purchase',
      activeBadge: 'Active',
    },
    account: {
      settingsTitle: 'Account & Launcher Settings',
      languageLabel: 'Launcher Language (Uzbek / English / Russian)',
      bgThemeLabel: 'Background Theme (Rank Holders)',
      bgThemeLocked: 'Unlock VIP, Legend, or Duke rank to customize launcher background themes.',
      saveSettings: 'Save Settings',
      saving: 'Saving...',
      logout: 'Sign Out',
      playerUsername: 'Player Username',
      selectedSkin: 'Select 3D Skin (Laby Style)',
      uploadSkin: 'Upload .png skin from device',
      resetSkin: 'Reset skin',
      ramLabel: 'Game RAM Allocation',
      interfaceTheme: 'Dark / Light Mode',
      darkModeDesc: 'Dark Frosted Glass active',
      lightModeDesc: 'Light Frosted Glass active',
      switchBtn: 'Switch',
      securityTitle: 'Security & 2FA Protection',
      enable2faTitle: 'Two-Factor Authentication (2FA)',
      enable2faDesc: 'Require 6-digit Authenticator, Gmail, or Telegram Bot code on login.',
      telegram2faTitle: 'Telegram Bot 2FA Protection',
      telegram2faDesc: 'Link Telegram Bot to receive 6-digit verification codes directly in Telegram.',
      linkTelegram2fa: 'Link Telegram Bot 2FA',
      verifyTotpTest: 'Test 2FA Code',
    },
    friends: {
      addTitle: 'Add Friend',
      addBtn: 'Add Friend',
      listTitle: 'Friends List',
      coopTitle: 'Play Together Without LAN (Online Co-op)',
      coopDesc: 'Create or join a shared Minecraft world with accepted friends over the cloud without same-LAN Wi-Fi.',
      hostCoop: 'Host Co-op World',
      joinCoop: 'Join & Play',
      playNoLan: 'Play Without LAN',
    },
  },

  ru: {
    nav: {
      home: 'Главная',
      catalog: 'Моды и Каталог',
      versions: 'Версии',
      servers: 'Серверы и LAN',
      friends: 'Друзья и Co-op',
      wallet: 'Баланс и Ранги',
      account: 'Аккаунт и Настройки',
      admin: 'Админ панель',
    },
    header: {
      version: 'Версия',
      lan: 'LAN',
      worlds: 'миров',
      play: 'Запустить игру',
      launching: 'Запуск...',
      login: 'Войти',
      openMenu: 'Открыть меню',
      toggleTheme: 'Сменить тему',
    },
    home: {
      badge: 'LenzyLauncher · SHA-256 Проверка',
      heroTitle: 'Быстрая загрузка, оригинальные моды и живой 3D мир',
      heroSubtitle: 'Выбирайте любую версию от 1.21.11 до 1.0, ставьте моды с Modrinth и играйте с друзьями без LAN.',
      selectVersion: 'Номер версии',
      selectLoader: 'Загрузчик (Loader)',
      downloadAppTitle: 'Отдельное приложение LenzyLauncher (Desktop App)',
      downloadAppDesc: 'Скачайте автономный установщик для автоматической проверки Java, загрузки модов и запуска игры.',
      downloadWin: 'Windows App (.bat)',
      downloadUnix: 'Linux / macOS (.sh)',
      installedContent: 'Установлено модов',
      packagesCount: 'пакетов',
      viewCatalog: 'Открыть каталог →',
      lanAndOnline: 'LAN и Co-op миры',
      joinNetwork: 'Перейти к серверам →',
      walletBalance: 'Баланс кошелька',
      topupCard: 'Пополнить картой →',
      securityStatus: 'Защита и Ранг',
      skinAndSecurity: '3D Скин и 2FA →',
      newsTitle: 'Новости и обновления лаунчера',
      guest: 'Гость',
      twoFaOn: '2FA Включена',
      protectedLabel: 'Защищён',
      rankLabel: 'Ранг',
      noRank: 'Обычный',
    },
    catalog: {
      all: 'Все',
      mod: 'Моды',
      modpack: 'Сборки',
      resourcepack: 'Текстуры',
      shader: 'Шейдеры',
      map: 'Карты',
      searchPlaceholder: 'Поиск модов, шейдеров или карт...',
      allVersions: 'Все версии',
      allLoaders: 'Все загрузчики',
      install: 'Установить',
      installed: 'Установлено',
      details: 'Подробнее',
      downloadFile: 'Скачать файл',
      downloads: 'скачиваний',
    },
    wallet: {
      title: 'Кошелёк и Магазин Рангов',
      subtitle: 'Пополняйте баланс переводом на карту с чеком и активируйте ранги VIP, Legend или Duke на 3 месяца.',
      currentBalance: 'Текущий баланс',
      activeRank: 'Активный ранг (3 мес.)',
      noRank: 'Ранг не активен',
      topupTitle: 'Пополнение картой',
      cardPaymentOnly: 'Только оплата картой',
      cardHolder: 'Владелец карты',
      copyCard: 'Копировать',
      copied: 'Скопировано!',
      step1Title: 'Шаг 1: Введите сумму',
      amountLabel: 'Сколько средств нужно? (UZS сум)',
      proceedToTopup: 'Перейти к оплате',
      step2Title: 'Шаг 2: Отправьте чек и комментарий',
      uploadReceipt: 'Загрузить фото чека (PNG / JPG)',
      commentLabel: 'Комментарий (необязательно)',
      commentPlaceholder: 'Например: Перевёл через Click, ник: ...',
      submitReceipt: 'Отправить чек админу',
      awaitingAdmin: 'Заявка отправлена! Ожидайте ответа администратора — баланс пополнится после проверки.',
      historyTitle: 'История пополнений',
      emptyHistory: 'История пополнений пока пуста.',
      statusSuccess: 'Успешно',
      statusFailed: 'Неуспешно',
      statusPending: 'Ожидайте админа',
      ranksTitle: 'Ранги и Косметика (на 3 месяца)',
      ranksSubtitle: 'Каждый ранг действует 3 месяца (90 дней) и открывает выбор фонов лаунчера',
      buy: 'Купить',
      activeBadge: 'Активен',
    },
    account: {
      settingsTitle: 'Настройки аккаунта и лаунчера',
      languageLabel: 'Язык лаунчера (O‘zbek / English / Русский)',
      bgThemeLabel: 'Фон лаунчера (для владельцев рангов)',
      bgThemeLocked: 'Активируйте ранг VIP, Legend или Duke, чтобы менять фон лаунчера.',
      saveSettings: 'Сохранить настройки',
      saving: 'Сохранение...',
      logout: 'Выйти',
      playerUsername: 'Ник игрока',
      selectedSkin: 'Выбор 3D скина (стиль Laby)',
      uploadSkin: 'Загрузить .png скин с устройства',
      resetSkin: 'Сбросить скин',
      ramLabel: 'Память RAM для игры',
      interfaceTheme: 'Тёмный / Светлый режим',
      darkModeDesc: 'Тёмное матовое стекло активно',
      lightModeDesc: 'Светлое матовое стекло активно',
      switchBtn: 'Переключить',
      securityTitle: 'Безопасность и защита 2FA',
      enable2faTitle: 'Двухфакторная защита (2FA)',
      enable2faDesc: 'Запрос 6-значного кода Authenticator, Gmail или Telegram Бота при входе.',
      telegram2faTitle: 'Защита 2FA через Telegram Бота',
      telegram2faDesc: 'Привяжите Telegram Бота и получайте коды подтверждения прямо в Telegram.',
      linkTelegram2fa: 'Привязать Telegram 2FA',
      verifyTotpTest: 'Проверить 2FA код',
    },
    friends: {
      addTitle: 'Добавить друга',
      addBtn: 'Добавить',
      listTitle: 'Список друзей',
      coopTitle: 'Совместная игра без LAN (Online Co-op)',
      coopDesc: 'Создавайте общий мир Minecraft с друзьями через облако без подключения к одной Wi-Fi сети.',
      hostCoop: 'Создать Co-op мир',
      joinCoop: 'Войти и играть',
      playNoLan: 'Играть без LAN',
    },
  },
};

export const BG_THEMES: Record<
  BgThemeId,
  { labelUz: string; labelEn: string; labelRu: string; gradientDark: string; gradientLight: string; accent: string }
> = {
  emerald: {
    labelUz: 'Zumrad Aurora (Standart)',
    labelEn: 'Emerald Aurora (Default)',
    labelRu: 'Изумрудная Аврора (Стандарт)',
    gradientDark: 'from-emerald-950/60 via-[#070A0E]/75 to-[#061412]/90',
    gradientLight: 'from-emerald-500/15 via-transparent to-teal-500/15',
    accent: '#10b981',
  },
  nether: {
    labelUz: 'Nether Qizil Qal’asi (VIP+)',
    labelEn: 'Nether Crimson Citadel (VIP+)',
    labelRu: 'Багровая Цитадель Незера (VIP+)',
    gradientDark: 'from-rose-950/65 via-[#0d070a]/80 to-amber-950/50',
    gradientLight: 'from-rose-500/15 via-transparent to-orange-500/15',
    accent: '#f43f5e',
  },
  end: {
    labelUz: 'End Tumanligi (VIP+)',
    labelEn: 'End Void Nebula (VIP+)',
    labelRu: 'Туманность Энда (VIP+)',
    gradientDark: 'from-violet-950/65 via-[#090710]/80 to-indigo-950/60',
    gradientLight: 'from-violet-500/15 via-transparent to-indigo-500/15',
    accent: '#8b5cf6',
  },
  gold: {
    labelUz: 'Oltin Imperiya (Legend+)',
    labelEn: 'Golden Empire (Legend+)',
    labelRu: 'Золотая Империя (Legend+)',
    gradientDark: 'from-amber-950/60 via-[#0c0a06]/80 to-yellow-950/50',
    gradientLight: 'from-amber-500/15 via-transparent to-yellow-500/15',
    accent: '#f59e0b',
  },
  obsidian: {
    labelUz: 'Duke Kosmik Obsidian (Duke)',
    labelEn: 'Duke Cosmic Obsidian (Duke)',
    labelRu: 'Космический Обсидиан (Duke)',
    gradientDark: 'from-sky-950/65 via-[#06090f]/82 to-cyan-950/55',
    gradientLight: 'from-sky-500/15 via-transparent to-cyan-500/15',
    accent: '#0ea5e9',
  },
};
