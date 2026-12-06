import { CARD_PAYMENT_DETAILS, store } from './store.ts';

export interface TelegramUpdatePayload {
  update_id?: number;
  message?: {
    message_id?: number;
    text?: string;
    caption?: string;
    chat?: { id: number; type?: string };
    from?: { id: number; username?: string; first_name?: string; last_name?: string };
    photo?: Array<{ file_id: string; width?: number; height?: number }>;
  };
  callback_query?: {
    id: string;
    data?: string;
    from?: { id: number; username?: string; first_name?: string };
    message?: { chat?: { id: number } };
  };
}

let commandsRegistered = false;
let registeredWebhookUrl = '';
let pollingTimer: ReturnType<typeof setInterval> | null = null;
let lastPolledUpdateId = 0;

export function getTelegramBotConfig() {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim() || '';
  const username = (process.env.TELEGRAM_BOT_USERNAME || 'lenzylauncher_bot').replace(/^@/, '');
  return { token, username, configured: Boolean(token) };
}

export async function sendTelegramBotMessage(
  chatId: string | number,
  text: string,
  replyMarkup?: Record<string, unknown>,
): Promise<boolean> {
  const { token } = getTelegramBotConfig();
  if (!token || !chatId) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: String(chatId),
        text,
        parse_mode: 'HTML',
        ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchTelegramUserAvatarPath(userId: string | number): Promise<string | undefined> {
  const { token } = getTelegramBotConfig();
  if (!token) return undefined;
  try {
    const photosRes = await fetch(
      `https://api.telegram.org/bot${token}/getUserProfilePhotos?user_id=${encodeURIComponent(String(userId))}&limit=1`,
    );
    if (!photosRes.ok) return undefined;
    const photosData = (await photosRes.json()) as {
      result?: { photos?: Array<Array<{ file_id: string }>> };
    };
    const firstSet = photosData.result?.photos?.[0];
    const best = firstSet?.[firstSet.length - 1];
    if (!best?.file_id) return undefined;
    const fileRes = await fetch(
      `https://api.telegram.org/bot${token}/getFile?file_id=${encodeURIComponent(best.file_id)}`,
    );
    if (!fileRes.ok) return undefined;
    const fileData = (await fileRes.json()) as { result?: { file_path?: string } };
    return fileData.result?.file_path;
  } catch {
    return undefined;
  }
}

function buildMainMenuKeyboard(appUrl?: string) {
  const rows: Array<Array<Record<string, unknown>>> = [];
  if (appUrl && appUrl.startsWith('https://')) {
    rows.push([{ text: '🚀 LenzyLauncherni ochish', url: appUrl }]);
  }
  rows.push([
    { text: '💳 Karta orqali to‘ldirish', callback_data: 'lenzy_pay' },
    { text: '👑 Ranklar (3 oy)', callback_data: 'lenzy_ranks' },
  ]);
  rows.push([
    { text: '💰 Balansim', callback_data: 'lenzy_balance' },
    { text: '🛡 Yordam', callback_data: 'lenzy_help' },
  ]);
  return { inline_keyboard: rows };
}

function formatUserBalanceReply(chatId: string, handle?: string): string {
  const user = store.findUserByTelegramChatOrHandle(chatId, handle);
  if (!user) {
    return [
      'ℹ️ Sizning Telegram hisobingiz hali LenzyLauncher profiliga bog‘lanmagan.',
      'Saytda <b>Telegram bot</b> bo‘limi orqali kiring yoki <b>Hisob -> Telegram 2FA</b> tugmasini bosing.',
    ].join('\n');
  }
  const rank = store.getActiveRank(user).toUpperCase();
  return [
    `👤 <b>O‘yinchi:</b> ${user.username}`,
    `💰 <b>Balans:</b> ${user.balanceUzs.toLocaleString('uz-UZ')} so‘m`,
    `👑 <b>Rank:</b> ${rank === 'NONE' ? 'Oddiy' : rank}`,
    `🎮 <b>Versiya:</b> ${user.selectedVersion}`,
    `🛡 <b>2FA Himoya:</b> ${user.twoFactorEnabled ? 'Yoqilgan' : 'O‘chirilgan'}`,
  ].join('\n');
}

export async function processTelegramUpdate(update: TelegramUpdatePayload, appUrl?: string): Promise<void> {
  const { token } = getTelegramBotConfig();

  if (update.callback_query) {
    const cq = update.callback_query;
    const chatId = String(cq.message?.chat?.id || cq.from?.id || '');
    const handle = cq.from?.username;
    if (token) {
      void fetch(`https://api.telegram.org/bot${token}/answerCallbackQuery`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ callback_query_id: cq.id }),
      }).catch(() => undefined);
    }
    if (!chatId) return;

    if (cq.data === 'lenzy_pay') {
      await sendTelegramBotMessage(
        chatId,
        [
          '💳 <b>Karta orqali balans to‘ldirish</b>',
          `Karta raqami: <code>${CARD_PAYMENT_DETAILS.cardNumber}</code>`,
          `Karta egasi: <b>${CARD_PAYMENT_DETAILS.cardHolder}</b>`,
          '',
          'To‘lov qilgach, chek rasmini saytdagi <b>Hamyon</b> bo‘limiga yuklang yoki shu botga rasm sifatida yuboring.',
        ].join('\n'),
      );
    } else if (cq.data === 'lenzy_ranks') {
      await sendTelegramBotMessage(
        chatId,
        [
          '👑 <b>LenzyLauncher Ranklari (har biri 3 oy amal qiladi)</b>',
          '• <b>VIP</b> — 25 000 so‘m (Shisha mavzular, VIP nishon)',
          '• <b>Legend</b> — 50 000 so‘m (8 kishilik Co-op, HD skin)',
          '• <b>Duke</b> — 100 000 so‘m (Barcha eksklyuziv mavzular va plash)',
        ].join('\n'),
      );
    } else if (cq.data === 'lenzy_balance') {
      await sendTelegramBotMessage(chatId, formatUserBalanceReply(chatId, handle));
    } else {
      await sendTelegramBotMessage(
        chatId,
        'Buyruqlar:\n/start — Asosiy menyu\n/balance — Balans va rank\n/pay — Karta ma’lumotlari\n/ranks — Rank narxlari',
      );
    }
    return;
  }

  const msg = update.message;
  if (!msg || !msg.chat) return;

  const chatId = String(msg.chat.id);
  const tgUserId = String(msg.from?.id || msg.chat.id);
  const tgUsername = msg.from?.username || msg.from?.first_name || `TG_${tgUserId.slice(-5)}`;
  const text = (msg.text || '').trim();

  // Handle /start LENZY_<6-digit-code> (Login / Register)
  const loginMatch = text.match(/LENZY_(\d{6})/);
  if (loginMatch) {
    const code = loginMatch[1];
    const avatarFilePath = await fetchTelegramUserAvatarPath(tgUserId);
    store.verifiedTelegramCodes.set(code, {
      telegramId: tgUserId,
      chatId,
      username: tgUsername,
      avatarFilePath,
      verifiedAt: Date.now(),
    });
    const ticket = store.telegramTickets.get(code);
    if (ticket) {
      ticket.verified = true;
      ticket.telegramId = tgUserId;
      ticket.telegramUsername = tgUsername;
    }

    await sendTelegramBotMessage(
      chatId,
      [
        '✅ <b>LenzyLauncher kirish tasdiqlandi!</b>',
        `👤 Profil: <b>@${tgUsername}</b>`,
        `🔑 Kod: <code>${code}</code>`,
        '',
        'Saytga qayting — hisobingiz avtomatik ulanadi (yoki «Botda tasdiqlandi — Kirish» tugmasini bosing).',
      ].join('\n'),
      appUrl && appUrl.startsWith('https://')
        ? { inline_keyboard: [[{ text: '🚀 Saytga qaytish', url: appUrl }]] }
        : undefined,
    );
    return;
  }

  // Handle /start 2FA_<6-digit-code> (Link Telegram 2FA)
  const link2faMatch = text.match(/2FA_(\d{6})/);
  if (link2faMatch) {
    const code = link2faMatch[1];
    store.verifiedTelegram2faCodes.set(code, {
      telegramId: tgUserId,
      chatId,
      username: tgUsername,
      verifiedAt: Date.now(),
    });
    await sendTelegramBotMessage(
      chatId,
      [
        '🛡 <b>Telegram 2FA himoyasi tayyor!</b>',
        `👤 Telegram: <b>@${tgUsername}</b>`,
        'Saytda «Tasdiqlash» tugmasini bosing — bundan buyon 2FA kodlari shu botga keladi.',
      ].join('\n'),
    );
    return;
  }

  // Handle Receipt Photo forwarded to bot
  if (msg.photo && msg.photo.length > 0) {
    const adminChatId = process.env.ADMIN_TELEGRAM_CHAT_ID?.trim();
    if (adminChatId && token) {
      const largest = msg.photo[msg.photo.length - 1];
      void fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: adminChatId,
          photo: largest.file_id,
          caption: `💳 Botga chek yuborildi\n👤 @${tgUsername} (ID: ${tgUserId})\n📝 ${msg.caption || 'Izoh yo‘q'}`,
        }),
      }).catch(() => undefined);
    }
    await sendTelegramBotMessage(
      chatId,
      '✅ Chek rasmi qabul qilindi! Tezkor tasdiqlash uchun saytdagi <b>Hamyon → Balansni to‘ldirish</b> bo‘limiga ham chekni yuklab qo‘ying.',
    );
    return;
  }

  if (text.startsWith('/pay')) {
    await sendTelegramBotMessage(
      chatId,
      [
        '💳 <b>Karta orqali to‘lov</b>',
        `Karta: <code>${CARD_PAYMENT_DETAILS.cardNumber}</code>`,
        `Egasi: <b>${CARD_PAYMENT_DETAILS.cardHolder}</b>`,
        '',
        'To‘lovdan keyin saytdagi Hamyon bo‘limidan chekni yuboring.',
      ].join('\n'),
    );
    return;
  }

  if (text.startsWith('/ranks')) {
    await sendTelegramBotMessage(
      chatId,
      [
        '👑 <b>Ranklar (3 oylik)</b>',
        '• VIP — 25 000 so‘m',
        '• Legend — 50 000 so‘m',
        '• Duke — 100 000 so‘m',
      ].join('\n'),
    );
    return;
  }

  if (text.startsWith('/balance')) {
    await sendTelegramBotMessage(chatId, formatUserBalanceReply(chatId, msg.from?.username));
    return;
  }

  if (text.startsWith('/help')) {
    await sendTelegramBotMessage(
      chatId,
      [
        '🎮 <b>LenzyLauncher Bot Buyruqlari</b>',
        '/start — Asosiy menyu',
        '/balance — Balans va rank holati',
        '/pay — Karta raqami va to‘lov',
        '/ranks — VIP / Legend / Duke narxlari',
      ].join('\n'),
    );
    return;
  }

  // Default /start welcome
  await sendTelegramBotMessage(
    chatId,
    [
      `👋 Assalomu alaykum, <b>@${tgUsername}</b>!`,
      'Bu <b>LenzyLauncher</b> rasmiy xavfsizlik va to‘lov boti.',
      '',
      'Saytga kirish, 2FA himoyasi va balans cheklarini boshqarish uchun quyidagi tugmalardan foydalaning:',
    ].join('\n'),
    buildMainMenuKeyboard(appUrl),
  );
}

export async function ensureTelegramBotReady(publicBaseUrl?: string): Promise<{
  webhookActive: boolean;
  webhookUrl: string;
}> {
  const { token } = getTelegramBotConfig();
  if (!token) return { webhookActive: false, webhookUrl: '' };

  if (!commandsRegistered) {
    commandsRegistered = true;
    void fetch(`https://api.telegram.org/bot${token}/setMyCommands`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        commands: [
          { command: 'start', description: 'Asosiy menyu va hisobni ulash' },
          { command: 'balance', description: 'Balans va rank holati' },
          { command: 'pay', description: 'Karta orqali balans to‘ldirish' },
          { command: 'ranks', description: 'VIP / Legend / Duke narxlari' },
          { command: 'help', description: 'Yordam va buyruqlar' },
        ],
      }),
    }).catch(() => undefined);
  }

  const cleanBase = (publicBaseUrl || '').replace(/\/$/, '');
  const canSetWebhook =
    cleanBase.startsWith('https://') &&
    !cleanBase.includes('localhost') &&
    !cleanBase.includes('127.0.0.1');

  if (canSetWebhook) {
    const targetUrl = `${cleanBase}/api/telegram/webhook`;
    if (registeredWebhookUrl !== targetUrl) {
      try {
        const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: targetUrl,
            allowed_updates: ['message', 'callback_query'],
          }),
        });
        if (res.ok) {
          registeredWebhookUrl = targetUrl;
          return { webhookActive: true, webhookUrl: targetUrl };
        }
      } catch {
        // fallback below
      }
    } else {
      return { webhookActive: true, webhookUrl: registeredWebhookUrl };
    }
  }

  return { webhookActive: Boolean(registeredWebhookUrl), webhookUrl: registeredWebhookUrl };
}

let activeSyncPromise: Promise<void> | null = null;

export async function syncTelegramUpdatesFallback(publicBaseUrl?: string): Promise<void> {
  if (activeSyncPromise) return activeSyncPromise;
  activeSyncPromise = (async () => {
    const { token } = getTelegramBotConfig();
    if (!token) return;
    try {
      const infoRes = await fetch(`https://api.telegram.org/bot${token}/getWebhookInfo`);
      if (infoRes.ok) {
        const info = (await infoRes.json()) as { result?: { url?: string } };
        if (info.result?.url) {
          registeredWebhookUrl = info.result.url;
          return; // Webhook is active; never call getUpdates to avoid 409 Conflict
        }
      }
      const updRes = await fetch(
        `https://api.telegram.org/bot${token}/getUpdates?offset=${lastPolledUpdateId ? lastPolledUpdateId + 1 : -40}&limit=40`,
      );
      if (!updRes.ok) return;
      const data = (await updRes.json()) as { result?: TelegramUpdatePayload[] };
      for (const upd of data.result || []) {
        if (upd.update_id && upd.update_id > lastPolledUpdateId) {
          lastPolledUpdateId = upd.update_id;
        }
        await processTelegramUpdate(upd, publicBaseUrl);
      }
    } catch {
      // Non-blocking sync
    }
  })().finally(() => {
    activeSyncPromise = null;
  });
  return activeSyncPromise;
}

export function startLocalTelegramPollingIfStandalone() {
  const { token } = getTelegramBotConfig();
  if (!token || process.env.VERCEL || pollingTimer) return;
  void ensureTelegramBotReady(process.env.PUBLIC_APP_URL);
  pollingTimer = setInterval(() => {
    void syncTelegramUpdatesFallback(process.env.PUBLIC_APP_URL);
  }, 4500);
}
