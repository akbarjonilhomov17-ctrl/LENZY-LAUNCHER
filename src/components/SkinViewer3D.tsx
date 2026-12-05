import React, { useEffect, useRef, useState } from 'react';
import {
  IdleAnimation,
  RunningAnimation,
  SkinViewer,
  WalkingAnimation,
  WaveAnimation,
} from 'skinview3d';

export type SkinModelType = 'classic' | 'slim';
export type SkinPoseMode = 'walk' | 'run' | 'wave' | 'idle';

export interface LabySkinPreset {
  id: string;
  label: string;
  mcUsername: string;
  model: SkinModelType;
}

export const LABY_SKIN_PRESETS: LabySkinPreset[] = [
  { id: 'laby_emerald', label: 'Dream', mcUsername: 'Dream', model: 'classic' },
  { id: 'laby_technoblade', label: 'Technoblade', mcUsername: 'Technoblade', model: 'classic' },
  { id: 'laby_notch', label: 'Notch', mcUsername: 'Notch', model: 'classic' },
  { id: 'laby_grian', label: 'Grian', mcUsername: 'Grian', model: 'classic' },
  { id: 'laby_phantom', label: 'MumboJumbo', mcUsername: 'MumboJumbo', model: 'classic' },
  { id: 'laby_royal', label: 'DanTDM', mcUsername: 'DanTDM', model: 'classic' },
  { id: 'laby_steve', label: 'Steve (Classic)', mcUsername: 'MHF_Steve', model: 'classic' },
  { id: 'laby_alex', label: 'Alex (Slim)', mcUsername: 'MHF_Alex', model: 'slim' },
];

export interface SkinViewer3DProps {
  skinId: string;
  skinModel?: SkinModelType;
  customSkinDataUrl?: string;
  lookupUsername?: string;
  username?: string;
  hasCape?: boolean;
  heightClass?: string;
  onModelChange?: (model: SkinModelType) => void;
}

function generateFallbackSkinCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  // Pixel-shaded Steve fallback if external skin servers are offline
  ctx.fillStyle = '#c89570';
  ctx.fillRect(0, 0, 32, 16);
  ctx.fillStyle = '#3b2416';
  ctx.fillRect(8, 0, 8, 8);
  ctx.fillRect(0, 8, 8, 3);
  ctx.fillRect(16, 8, 8, 3);
  ctx.fillRect(24, 8, 8, 8);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(9, 11, 2, 1);
  ctx.fillRect(13, 11, 2, 1);
  ctx.fillStyle = '#10b981';
  ctx.fillRect(10, 11, 1, 1);
  ctx.fillRect(13, 11, 1, 1);
  ctx.fillStyle = '#141a24';
  ctx.fillRect(16, 16, 24, 16);
  ctx.fillStyle = '#10b981';
  ctx.fillRect(22, 20, 4, 5);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 16, 16, 16);
  ctx.fillRect(16, 48, 16, 16);
  ctx.fillStyle = '#141a24';
  ctx.fillRect(40, 16, 16, 12);
  ctx.fillRect(32, 48, 16, 12);
  ctx.fillStyle = '#c89570';
  ctx.fillRect(40, 28, 16, 4);
  ctx.fillRect(32, 60, 16, 4);
  return canvas;
}

function generateLenzyCapeCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#064e3b';
  ctx.fillRect(0, 0, 64, 32);
  ctx.fillStyle = '#10b981';
  ctx.fillRect(1, 1, 10, 16);
  ctx.fillStyle = '#042f2e';
  ctx.fillRect(2, 2, 8, 14);
  ctx.fillStyle = '#34d399';
  ctx.fillRect(3, 5, 1, 6);
  ctx.fillRect(3, 10, 3, 1);
  ctx.fillRect(7, 5, 3, 1);
  ctx.fillRect(8, 7, 1, 2);
  ctx.fillRect(7, 10, 3, 1);
  return canvas;
}

export function resolveSkinPreset(skinId: string): LabySkinPreset {
  return (
    LABY_SKIN_PRESETS.find((p) => p.id === skinId) ||
    LABY_SKIN_PRESETS.find((p) => p.mcUsername.toLowerCase() === skinId.toLowerCase()) ||
    LABY_SKIN_PRESETS[0]
  );
}

export function SkinViewer3D({
  skinId,
  skinModel = 'classic',
  customSkinDataUrl,
  lookupUsername,
  username,
  hasCape = false,
  heightClass = 'h-80',
  onModelChange,
}: SkinViewer3DProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewerRef = useRef<SkinViewer | null>(null);

  const [pose, setPose] = useState<SkinPoseMode>('walk');
  const [autoRotate, setAutoRotate] = useState(true);
  const [webglFailed, setWebglFailed] = useState(false);

  const preset = resolveSkinPreset(skinId);
  const displayLabel = customSkinDataUrl
    ? username || 'Custom Skin'
    : lookupUsername || preset.mcUsername;

  // Create skinview3d viewer once
  useEffect(() => {
    const wrapper = wrapperRef.current;
    const canvas = canvasRef.current;
    if (!wrapper || !canvas) return;

    let viewer: SkinViewer;
    try {
      const w = Math.max(wrapper.clientWidth, 240);
      const h = Math.max(wrapper.clientHeight, 240);
      viewer = new SkinViewer({
        canvas,
        width: w,
        height: h,
        skin: generateFallbackSkinCanvas(),
        model: skinModel === 'slim' ? 'slim' : 'default',
        zoom: 0.86,
        fov: 45,
      });
      viewer.controls.enableZoom = true;
      viewer.controls.enablePan = false;
      viewer.autoRotate = true;
      viewer.autoRotateSpeed = 0.55;
      viewer.animation = new WalkingAnimation();
      viewerRef.current = viewer;
    } catch {
      setWebglFailed(true);
      return;
    }

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || viewer.disposed) return;
      const w = Math.max(Math.round(entry.contentRect.width), 200);
      const h = Math.max(Math.round(entry.contentRect.height), 220);
      viewer.setSize(w, h);
    });
    resizeObserver.observe(wrapper);

    return () => {
      resizeObserver.disconnect();
      viewerRef.current = null;
      viewer.dispose();
    };
  }, []);

  // Load actual 64x64 Mojang/Laby skin texture or uploaded .png whenever skin changes
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.disposed) return;

    const modelType = skinModel === 'slim' ? 'slim' : 'default';
    let cancelled = false;

    const loadTexture = async () => {
      if (customSkinDataUrl) {
        try {
          await viewer.loadSkin(customSkinDataUrl, { model: modelType });
          return;
        } catch {
          // fallback below
        }
      }

      const targetNick =
        lookupUsername && /^[a-zA-Z0-9_]{2,16}$/.test(lookupUsername.trim())
          ? lookupUsername.trim()
          : preset.mcUsername;

      try {
        await viewer.loadSkin(`/api/skin/lookup?name=${encodeURIComponent(targetNick)}`, {
          model: modelType,
        });
      } catch {
        if (!cancelled && !viewer.disposed) {
          viewer.loadSkin(generateFallbackSkinCanvas(), { model: modelType });
        }
      }
    };

    void loadTexture();
    return () => {
      cancelled = true;
    };
  }, [skinId, skinModel, customSkinDataUrl, lookupUsername, preset.mcUsername]);

  // Update Cape + NameTag
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.disposed) return;
    if (hasCape) {
      viewer.loadCape(generateLenzyCapeCanvas());
    } else {
      viewer.resetCape();
    }
    viewer.nameTag = username || displayLabel || null;
  }, [hasCape, username, displayLabel]);

  // Update Animation Mode & AutoRotate
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.disposed) return;
    viewer.autoRotate = autoRotate;
    if (pose === 'walk') {
      const anim = new WalkingAnimation();
      anim.speed = 0.9;
      viewer.animation = anim;
    } else if (pose === 'run') {
      const anim = new RunningAnimation();
      anim.speed = 0.85;
      viewer.animation = anim;
    } else if (pose === 'wave') {
      viewer.animation = new WaveAnimation('right');
    } else {
      viewer.animation = new IdleAnimation();
    }
  }, [pose, autoRotate]);

  return (
    <div className="space-y-2.5">
      <div className="relative rounded-2xl border border-zinc-200/70 dark:border-white/10 bg-gradient-to-b from-[#131b24] via-[#0e141c] to-[#080c10] overflow-hidden">
        {/* Top studio strip — clean dark rgba (no backdrop-blur over WebGL canvas) */}
        <div className="flex items-center justify-between px-3.5 py-2 border-b border-white/10 bg-[#0b1016]/90 text-[11px] text-zinc-300">
          <span className="truncate font-semibold">
            laby.net / SkinView3D · {displayLabel}
          </span>
          {onModelChange && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onModelChange('classic')}
                className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                  skinModel === 'classic'
                    ? 'bg-emerald-600 text-white'
                    : 'text-zinc-400 hover:text-white bg-white/5'
                }`}
              >
                Classic
              </button>
              <button
                type="button"
                onClick={() => onModelChange('slim')}
                className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                  skinModel === 'slim'
                    ? 'bg-emerald-600 text-white'
                    : 'text-zinc-400 hover:text-white bg-white/5'
                }`}
              >
                Slim
              </button>
            </div>
          )}
        </div>

        {webglFailed ? (
          <div className={`${heightClass} flex flex-col items-center justify-center p-6 text-center text-xs text-zinc-400`}>
            <img
              src={`/api/skin/head?name=${encodeURIComponent(preset.mcUsername)}`}
              alt={displayLabel}
              className="w-20 h-20 rounded-xl mb-3 border border-emerald-500/40"
            />
            <p className="font-semibold text-zinc-200">{displayLabel}</p>
            <p className="mt-1 text-zinc-400">Brauzer WebGL ni cheklagan, 2D ko‘rinish faol.</p>
          </div>
        ) : (
          <div ref={wrapperRef} className={`w-full ${heightClass} flex items-center justify-center`}>
            <canvas ref={canvasRef} className="cursor-grab active:cursor-grabbing block" />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-t border-white/10 bg-[#080c11]/95 text-[11px] text-zinc-300">
          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
              autoRotate ? 'bg-white/10 text-emerald-400' : 'text-zinc-400 hover:text-white'
            }`}
          >
            {autoRotate ? '360° Aylanish: Yoq' : '360° Aylanish: O‘ch'}
          </button>
          <div className="flex items-center gap-1 shrink-0">
            {[
              { id: 'walk', label: 'Yurish' },
              { id: 'run', label: 'Yugurish' },
              { id: 'wave', label: 'Salom' },
              { id: 'idle', label: 'Turish' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPose(p.id as SkinPoseMode)}
                className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                  pose === p.id
                    ? 'bg-emerald-600 text-white'
                    : 'text-zinc-400 hover:text-white hover:bg-white/10'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
