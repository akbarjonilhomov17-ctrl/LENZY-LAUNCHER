import React, { useState } from 'react';
import { Globe, Plus, RefreshCw, Server, Square, Users, Wifi } from 'lucide-react';
import type { LanRoomEntry, LauncherUser, OnlineServerEntry } from '../types';
import { GlassSelect } from './GlassSelect';

interface ServersLanSectionProps {
  servers: OnlineServerEntry[];
  lanRooms: LanRoomEntry[];
  user: LauncherUser | null;
  token: string | null;
  wsConnected: boolean;
  onRequireAuth: () => void;
  onRefreshSync: () => void;
  onLaunchServer: (address: string, label: string) => void;
}

const GAMEMODE_OPTIONS = [
  { value: 'Omon qolish', label: 'Omon qolish' },
  { value: 'Ijodiy', label: 'Ijodiy' },
  { value: 'Sarguzasht', label: 'Sarguzasht' },
  { value: 'Hardkor', label: 'Hardkor' },
];

export function ServersLanSection({
  servers,
  lanRooms,
  user,
  token,
  wsConnected,
  onRequireAuth,
  onRefreshSync,
  onLaunchServer,
}: ServersLanSectionProps) {
  const [worldName, setWorldName] = useState('');
  const [gameMode, setGameMode] = useState<LanRoomEntry['gameMode']>('Omon qolish');
  const [port, setPort] = useState(25565);
  const [maxPlayers, setMaxPlayers] = useState(8);
  const [subnet, setSubnet] = useState('192.168.1.0/24');
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function handleHostLan(e: React.FormEvent) {
    e.preventDefault();
    if (!token) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/lan/host', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          worldName: worldName || `${user?.username || 'Player'} LAN Dunyosi`,
          mcVersion: user?.selectedVersion || '1.21.11-Fabric',
          gameMode,
          port,
          maxPlayers,
          networkSubnet: subnet,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'LAN xonasi yaratilmadi.');
      setWorldName('');
      setFeedback(`LAN serveri ochildi! Xona kodi: ${data.room.roomCode} (${data.room.localIp}:${data.room.port})`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Xatolik yuz berdi.');
    } finally {
      setBusy(false);
    }
  }

  async function handleJoinLan(roomId?: string, code?: string) {
    if (!token) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/lan/join', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ roomId, roomCode: code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'LAN xonasiga ulanib bo‘lmadi.');
      onLaunchServer(`${data.room.localIp}:${data.room.port}`, `${data.room.worldName} (LAN)`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Xatolik yuz berdi.');
    } finally {
      setBusy(false);
    }
  }

  async function handleStopLan(roomId: string) {
    if (!token) return;
    await fetch('/api/lan/stop', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ roomId }),
    });
  }

  return (
    <div className="space-y-8">
      {/* LAN Network Discovery */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 rounded-2xl border glass-panel p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                <Wifi className="w-4 h-4 text-emerald-500" />
                <span>Mahalliy tarmoq (LAN) sinxronizatsiyasi</span>
                <span aria-hidden="true">·</span>
                <span>{wsConnected ? 'Jonli WebSocket ulangan' : 'Qayta ulanmoqda'}</span>
              </div>
              <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 mt-1">
                Bitta tarmoqdagi faol LAN dunyolar
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="Kod: LZ-4092"
                className="w-32 px-3 py-1.5 text-xs font-mono rounded-xl border glass-subtle"
              />
              <button
                type="button"
                disabled={!joinCode.trim() || busy}
                onClick={() => handleJoinLan(undefined, joinCode)}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                Kod bilan kirish
              </button>
            </div>
          </div>

          {feedback && (
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300">
              {feedback}
            </div>
          )}

          {lanRooms.length === 0 ? (
            <div className="p-8 text-center rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 text-sm text-zinc-500 dark:text-zinc-400">
              Hozircha tarmoqda ochiq LAN serveri yo‘q. O‘ng tomondagi forma orqali birinchi bo‘lib oching.
            </div>
          ) : (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {lanRooms.map((room) => {
                const isHost = user && room.hostUid === user.uid;
                return (
                  <div
                    key={room.id}
                    className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {room.worldName}
                        </span>
                        <span className="font-mono text-xs text-emerald-600 dark:text-emerald-400">
                          {room.roomCode}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                        <span>Mezbon: {room.hostUsername}</span>
                        <span aria-hidden="true">·</span>
                        <span>{room.mcVersion}</span>
                        <span aria-hidden="true">·</span>
                        <span>{room.gameMode}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {room.localIp}:{room.port} ({room.networkSubnet})
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="inline-flex items-center gap-1 text-xs font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
                        <Users className="w-3.5 h-3.5" />
                        {room.playersCount}/{room.maxPlayers}
                      </span>
                      {isHost && (
                        <button
                          type="button"
                          onClick={() => handleStopLan(room.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-500/40 text-red-500 text-xs font-semibold hover:bg-red-500/10"
                        >
                          <Square className="w-3 h-3" />
                          <span>Yopish</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleJoinLan(room.id)}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                      >
                        LAN ga qo‘shilish
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Host LAN Form */}
        <form
          onSubmit={handleHostLan}
          className="rounded-2xl border glass-panel p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Plus className="w-5 h-5 text-emerald-500" />
            <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              LAN Dunyo yaratish
            </h3>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Bitta Wi-Fi yoki mahalliy tarmoqdagi do‘stlaringiz bilan o‘ynash uchun server oching. LAN siz o‘ynash uchun Do‘stlar bo‘limidagi Cloud Co-op dan foydalaning.
          </p>

          <div>
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
              Dunyo nomi
            </label>
            <input
              type="text"
              value={worldName}
              onChange={(e) => setWorldName(e.target.value)}
              placeholder="Do‘stlar Survival"
              className="w-full px-3 py-2 text-sm rounded-xl border glass-subtle"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                O‘yin rejimi
              </label>
              <GlassSelect
                value={gameMode}
                onChange={(val) => setGameMode(val as LanRoomEntry['gameMode'])}
                options={GAMEMODE_OPTIONS}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                Maks. o‘yinchi
              </label>
              <input
                type="number"
                min={2}
                max={32}
                value={maxPlayers}
                onChange={(e) => setMaxPlayers(Number(e.target.value))}
                className="w-full px-3 py-2.5 text-xs font-mono rounded-xl border glass-subtle"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                LAN Port
              </label>
              <input
                type="number"
                min={1024}
                max={65535}
                value={port}
                onChange={(e) => setPort(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs font-mono rounded-xl border glass-subtle"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                Tarmoq (Subnet)
              </label>
              <input
                type="text"
                value={subnet}
                onChange={(e) => setSubnet(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono rounded-xl border glass-subtle"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors disabled:opacity-50"
          >
            {busy ? 'Ochilmoqda...' : 'LAN Serverini ishga tushirish'}
          </button>
        </form>
      </div>

      {/* Online Synchronized Servers */}
      <div className="rounded-2xl border glass-panel p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Globe className="w-5 h-5 text-emerald-500" />
            <div>
              <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                Onlayn sinxronlangan serverlar
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Real vaqtda WebSocket orqali yangilanuvchi hamkor serverlar ro‘yxati
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRefreshSync}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-300/80 dark:border-white/15 glass-subtle text-xs font-semibold hover:border-emerald-500/40 shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sinxronlash</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {servers.map((srv) => (
            <div
              key={srv.id}
              className="rounded-xl border glass-subtle p-4 flex flex-col justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Server className="w-4 h-4 text-emerald-500" />
                    <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">{srv.name}</h3>
                  </div>
                  <span className="font-mono text-xs tabular-nums text-emerald-600 dark:text-emerald-400">
                    {srv.pingMs} ms · {srv.tps.toFixed(1)} TPS
                  </span>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-300">{srv.motdUz}</p>
                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                  <span className="font-mono">{srv.address}</span>
                  <span aria-hidden="true">·</span>
                  <span>{srv.region}</span>
                  <span aria-hidden="true">·</span>
                  <span>v{srv.mcVersion}</span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-zinc-200 dark:border-zinc-800">
                <span className="text-xs font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
                  {srv.playersOnline} / {srv.maxPlayers} o‘yinchi
                </span>
                <button
                  type="button"
                  onClick={() => onLaunchServer(srv.address, srv.name)}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
                >
                  Serverga kirish
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
