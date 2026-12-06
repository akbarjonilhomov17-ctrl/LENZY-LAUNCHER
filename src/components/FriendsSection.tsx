import React, { useEffect, useState } from 'react';
import { Check, Cloud, Play, Plus, Send, Square, UserPlus, Users, X } from 'lucide-react';
import { TRANSLATIONS } from '../i18n';
import type { AppLanguage, CoopRoomEntry, FriendItem, LauncherUser } from '../types';
import { GlassSelect } from './GlassSelect';

interface FriendsSectionProps {
  user: LauncherUser | null;
  token: string | null;
  language: AppLanguage;
  onRequireAuth: () => void;
  refreshTrigger: number;
  onLaunchCoop: (room: CoopRoomEntry) => void;
}

const PRESENCE_LABEL: Record<FriendItem['onlineStatus'], string> = {
  online: 'Onlayn',
  playing: 'O‘yinda',
  offline: 'Oflayn',
};

const GAMEMODE_OPTIONS = [
  { value: 'Omon qolish', label: 'Omon qolish (Survival)' },
  { value: 'Ijodiy', label: 'Ijodiy (Creative)' },
  { value: 'Sarguzasht', label: 'Sarguzasht (Adventure)' },
  { value: 'Hardkor', label: 'Hardkor (Hardcore)' },
];

export function FriendsSection({
  user,
  token,
  language,
  onRequireAuth,
  refreshTrigger,
  onLaunchCoop,
}: FriendsSectionProps) {
  const t = TRANSLATIONS[language].friends;
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [coopRooms, setCoopRooms] = useState<CoopRoomEntry[]>([]);
  const [query, setQuery] = useState('');
  const [worldName, setWorldName] = useState('');
  const [gameMode, setGameMode] = useState<CoopRoomEntry['gameMode']>('Omon qolish');
  const [coopCode, setCoopCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadAll() {
    if (!token) return;
    setLoading(true);
    try {
      const [frRes, cpRes] = await Promise.all([
        fetch('/api/friends', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/coop/rooms', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      const frData = await frRes.json();
      const cpData = await cpRes.json();
      if (frRes.ok && Array.isArray(frData.friends)) setFriends(frData.friends);
      if (cpRes.ok && Array.isArray(cpData.rooms)) setCoopRooms(cpData.rooms);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, [token, refreshTrigger]);

  if (!user || !token) {
    return (
      <div className="rounded-2xl border glass-panel p-10 text-center space-y-4">
        <Users className="w-10 h-10 text-emerald-500 mx-auto" />
        <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">{t.coopTitle}</h2>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">{t.coopDesc}</p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
        >
          Hisobga kirish
        </button>
      </div>
    );
  }

  async function handleAddFriend(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    const res = await fetch('/api/friends/add', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ query }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Do‘st qo‘shib bo‘lmadi.');
      return;
    }
    setQuery('');
    setMessage('Do‘stlik so‘rovi yuborildi va ro‘yxat yangilandi.');
    await loadAll();
  }

  async function handleRespond(id: string, action: 'accept' | 'decline') {
    await fetch('/api/friends/respond', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ id, action }),
    });
    await loadAll();
  }

  async function handleInvite(friendUid: string, friendName: string) {
    await fetch('/api/friends/invite', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ friendUid, roomName: user?.selectedVersion }),
    });
    setMessage(`${friendName} ga o‘yinga taklifnoma yuborildi.`);
  }

  async function handleHostCoop(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch('/api/coop/host', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        worldName: worldName || `${user?.username} Co-op Dunyosi`,
        mcVersion: user?.selectedVersion || '1.21.11-Fabric',
        gameMode,
      }),
    });
    const data = await res.json();
    if (res.ok && data.room) {
      setWorldName('');
      setMessage(`Cloud Co-op dunyo ochildi! Kod: ${data.room.roomCode}`);
      await loadAll();
      onLaunchCoop(data.room);
    }
  }

  async function handleJoinCoop(roomId?: string, code?: string) {
    setError(null);
    const res = await fetch('/api/coop/join', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ roomId, roomCode: code }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Co-op xonasiga ulanib bo‘lmadi.');
      return;
    }
    await loadAll();
    onLaunchCoop(data.room);
  }

  async function handleStopCoop(roomId: string) {
    await fetch('/api/coop/stop', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ roomId }),
    });
    await loadAll();
  }

  const DEFAULT_AVATAR = '/assets/aistudio/l__1__297b10ca.png';

  return (
    <div className="space-y-6">
      {/* Cloud Co-op Without LAN */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 rounded-2xl border border-emerald-500/30 glass-panel p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-500">
                <Cloud className="w-4 h-4" />
                <span>{t.playNoLan}</span>
              </div>
              <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 mt-0.5">{t.coopTitle}</h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">{t.coopDesc}</p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <input
                type="text"
                value={coopCode}
                onChange={(e) => setCoopCode(e.target.value.toUpperCase())}
                placeholder="COOP-1234"
                className="w-28 px-3 py-2 text-xs font-mono rounded-xl border glass-subtle"
              />
              <button
                type="button"
                disabled={!coopCode.trim()}
                onClick={() => handleJoinCoop(undefined, coopCode)}
                className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50"
              >
                Kirish
              </button>
            </div>
          </div>

          {coopRooms.length === 0 ? (
            <div className="p-6 text-center rounded-xl border border-dashed border-zinc-300 dark:border-white/15 text-xs text-zinc-500">
              Hozircha faol Co-op dunyolar yo‘q. O‘ng tomondan birinchi bulutli dunyoni yarating!
            </div>
          ) : (
            <div className="divide-y divide-zinc-200/60 dark:divide-white/10">
              {coopRooms.map((room) => (
                <div key={room.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm">{room.worldName}</span>
                      <span className="text-xs font-mono text-emerald-500">{room.roomCode}</span>
                    </div>
                    <div className="text-xs text-zinc-500">
                      Mezbon: {room.hostUsername} · {room.mcVersion} · {room.gameMode} · {room.players.length}/{room.maxPlayers}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {room.hostUid === user.uid && (
                      <button
                        type="button"
                        onClick={() => handleStopCoop(room.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-500/40 text-red-500 text-xs font-semibold"
                      >
                        <Square className="w-3 h-3" />
                        <span>Yopish</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleJoinCoop(room.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{t.joinCoop}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <form onSubmit={handleHostCoop} className="rounded-2xl border glass-panel p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Plus className="w-5 h-5 text-emerald-500" />
            <h3 className="text-base font-bold">{t.hostCoop}</h3>
          </div>
          <div>
            <label className="block text-xs text-zinc-500 mb-1">Dunyo nomi</label>
            <input
              type="text"
              value={worldName}
              onChange={(e) => setWorldName(e.target.value)}
              placeholder={`${user.username} Dunyosi`}
              className="w-full px-3 py-2 text-sm rounded-xl border glass-subtle"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-500 mb-1">O‘yin rejimi</label>
            <GlassSelect
              value={gameMode}
              onChange={(v) => setGameMode(v as CoopRoomEntry['gameMode'])}
              options={GAMEMODE_OPTIONS}
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
          >
            {t.hostCoop}
          </button>
        </form>
      </div>

      {/* Add Friend */}
      <form onSubmit={handleAddFriend} className="rounded-2xl border glass-panel p-5 sm:p-6 space-y-3">
        <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">{t.addTitle}</h2>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            required
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="O‘yinchi niki yoki email (masalan: SardorCraft)"
            className="flex-1 px-3.5 py-2.5 text-sm rounded-xl border glass-subtle focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-4 h-4" />
            <span>{t.addBtn}</span>
          </button>
        </div>
        {error && <p className="text-xs text-red-500">{error}</p>}
        {message && <p className="text-xs text-emerald-500">{message}</p>}
      </form>

      {/* Friends List */}
      <div className="rounded-2xl border glass-panel p-5 sm:p-6 space-y-4">
        <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
          {t.listTitle} ({friends.length})
        </h3>

        {loading ? (
          <p className="text-sm text-zinc-500">Yuklanmoqda...</p>
        ) : friends.length === 0 ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Ro‘yxat bo‘sh. Yuqoridagi qidiruv orqali <strong className="text-zinc-700 dark:text-zinc-200">SardorCraft</strong> ni qo‘shib ko‘ring.
          </p>
        ) : (
          <div className="divide-y divide-zinc-200/60 dark:divide-white/10">
            {friends.map((f) => (
              <div key={f.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src={f.avatarUrl || DEFAULT_AVATAR}
                    alt={f.username}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = DEFAULT_AVATAR;
                    }}
                    className="w-10 h-10 rounded-lg object-cover border border-zinc-200/80 dark:border-white/15 shrink-0"
                  />
                  <div>
                    <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{f.username}</div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                      <span
                        className={
                          f.onlineStatus === 'playing'
                            ? 'text-emerald-500 font-medium'
                            : f.onlineStatus === 'online'
                              ? 'text-sky-500 font-medium'
                              : ''
                        }
                      >
                        {PRESENCE_LABEL[f.onlineStatus]}
                      </span>
                      {f.playingVersion && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{f.playingVersion}</span>
                        </>
                      )}
                      {f.status === 'pending' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-500">Kutilmoqda</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {f.status === 'pending' && f.direction === 'incoming' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleRespond(f.id, 'accept')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Qabul qilish</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRespond(f.id, 'decline')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Rad etish</span>
                      </button>
                    </>
                  ) : (
                    <>
                      {f.status === 'accepted' && (
                        <button
                          type="button"
                          onClick={() => handleInvite(f.friendUid, f.username)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-emerald-600 hover:text-white text-xs font-semibold transition-colors"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>O‘yinga taklif</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRespond(f.id, 'decline')}
                        className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-500 hover:text-red-500"
                      >
                        O‘chirish
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
