import React, { useMemo, useState } from 'react';
import {
  Home,
  LayoutGrid,
  Clock,
  BookOpen,
  Plus,
  FolderOpen,
  Image as ImageIcon,
  Search,
  ArrowRight,
  Trash2,
  Box,
  Code2,
  Globe2,
  ArrowRightLeft,
  Save,
  UserCircle2,
  Download,
} from 'lucide-react';
import { PrefabItem } from '../../types/bloxd';
import { BloxdAccount } from '../../utils/bloxdAccount';
import { BLOXD_PREFABS } from '../../data/prefabs';
import { RecentPlaceSummary, formatRelativeTime } from '../../utils/recentPlaces';
import { isDesktopApp } from '../../utils/environment';

import heroMeadowImg from '../../assets/images/hero_bloxd_meadow_1798720657999.jpg';
import watchtowerImg from '../../assets/images/tpl_watchtower_1798720658937.jpg';
import cottageImg from '../../assets/images/tpl_cottage_1798720658717.jpg';
import obbySpiralImg from '../../assets/images/tpl_obby_spiral_1798720659383.jpg';
import cyberArenaImg from '../../assets/images/tpl_cyber_arena_1798720659067.jpg';
import skyIslandImg from '../../assets/images/tpl_sky_island_1798720659338.jpg';

type HomeSection = 'home' | 'templates' | 'recent' | 'learn';

const TEMPLATE_IMAGES: Record<string, string> = {
  bloxd_meadow_spawn: heroMeadowImg,
  medieval_watchtower: watchtowerImg,
  cozy_cottage: cottageImg,
  bloxd_obby_spiral: obbySpiralImg,
  cyber_arena: cyberArenaImg,
  floating_sky_island: skyIslandImg,
};

interface TemplateCardProps {
  title: string;
  subtitle: string;
  meta: string;
  image?: string;
  isBaseplate?: boolean;
  onClick: () => void;
}

const BaseplatePreview: React.FC = () => (
  <div className="relative w-full h-full bg-[#16181d] overflow-hidden flex items-center justify-center">
    <svg
      viewBox="0 0 320 240"
      className="w-full h-full"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="bpSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1e293b" />
          <stop offset="65%" stopColor="#161b24" />
          <stop offset="100%" stopColor="#121419" />
        </linearGradient>
        <linearGradient id="bpTop" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#2a313d" />
          <stop offset="100%" stopColor="#1f242e" />
        </linearGradient>
      </defs>
      <rect width="320" height="240" fill="url(#bpSky)" />
      <g transform="translate(160, 126)">
        <polygon points="0,-68 112,-14 0,40 -112,-14" fill="url(#bpTop)" stroke="#38bdf8" strokeOpacity="0.35" strokeWidth="1" />
        <polygon points="-112,-14 0,40 0,58 -112,4" fill="#171b22" stroke="#27272a" strokeWidth="1" />
        <polygon points="112,-14 0,40 0,58 112,4" fill="#12151a" stroke="#27272a" strokeWidth="1" />
        {[-3, -2, -1, 0, 1, 2, 3].map((i) => {
          const t = i / 4;
          const x1 = -112 + (t + 1) * 56;
          const y1 = -14 - (t + 1) * 27;
          const x2 = x1 + 112;
          const y2 = y1 + 54;
          return (
            <line
              key={`a-${i}`}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="#3f4a5e"
              strokeOpacity="0.45"
              strokeWidth="0.9"
            />
          );
        })}
        {[-3, -2, -1, 0, 1, 2, 3].map((i) => {
          const t = i / 4;
          const x1 = 112 - (t + 1) * 56;
          const y1 = -14 - (t + 1) * 27;
          const x2 = x1 - 112;
          const y2 = y1 + 54;
          return (
            <line
              key={`b-${i}`}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="#3f4a5e"
              strokeOpacity="0.45"
              strokeWidth="0.9"
            />
          );
        })}
        {/* Subtle spawn block indicator */}
        <polygon points="0,-24 14,-17 0,-10 -14,-17" fill="#38bdf8" fillOpacity="0.85" />
        <polygon points="-14,-17 0,-10 0,-6 -14,-13" fill="#0284c7" />
        <polygon points="14,-17 0,-10 0,-6 14,-13" fill="#0369a1" />
      </g>
    </svg>
  </div>
);

const MediaThumb: React.FC<{
  src?: string;
  alt: string;
  fallbackTitle: string;
  isBaseplate?: boolean;
}> = ({ src, alt, fallbackTitle, isBaseplate }) => {
  const [failed, setFailed] = useState(false);

  if (isBaseplate || !src || failed) {
    if (isBaseplate) return <BaseplatePreview />;
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#1f242e] via-[#18181b] to-[#121214] flex flex-col items-center justify-center gap-2 text-zinc-400">
        <Box className="w-6 h-6 text-[#38bdf8]" />
        <span className="text-xs font-medium px-3 text-center truncate max-w-full">
          {fallbackTitle}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
    />
  );
};

const TemplateCard: React.FC<TemplateCardProps> = ({
  title,
  subtitle,
  meta,
  image,
  isBaseplate,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className="group text-left flex flex-col bg-[#18181b] hover:bg-[#1f1f24] border border-[#27272a] hover:border-[#3f3f46] rounded-lg overflow-hidden transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8]"
  >
    <div className="aspect-[4/3] w-full bg-[#121214] overflow-hidden relative">
      <MediaThumb src={image} alt={title} fallbackTitle={title} isBaseplate={isBaseplate} />
      <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200" />
    </div>
    <div className="p-3.5 flex flex-col gap-1 min-w-0">
      <div className="text-sm font-semibold text-zinc-100 truncate group-hover:text-white">
        {title}
      </div>
      <div className="text-xs text-zinc-400 line-clamp-1">{subtitle}</div>
      <div className="text-[11px] text-zinc-500 tabular-nums truncate pt-0.5">{meta}</div>
    </div>
  </button>
);

export interface StudioHomePageProps {
  activeWorldName: string;
  activeBlockCount: number;
  activeScriptCount: number;
  hasActiveSession: boolean;
  recentPlaces: RecentPlaceSummary[];
  onResumeEditor: () => void;
  onCreateBlankPlace: () => void;
  onOpenTemplate: (prefab: PrefabItem) => void;
  onOpenRecentPlace: (placeId: string) => void;
  onDeleteRecentPlace: (placeId: string) => void;
  onSaveCurrentToRecent: () => void;
  onOpenImport: () => void;
  onOpenTexturePack: () => void;
  onOpenCommunity: () => void;
  onOpenConverter: () => void;
  onOpenDownload?: () => void;
  onOpenRobloxToBloxd?: () => void;
  account: BloxdAccount | null;
  onOpenAccount: () => void;
}

export const StudioHomePage: React.FC<StudioHomePageProps> = ({
  activeWorldName,
  activeBlockCount,
  activeScriptCount,
  hasActiveSession,
  recentPlaces,
  onResumeEditor,
  onCreateBlankPlace,
  onOpenTemplate,
  onOpenRecentPlace,
  onDeleteRecentPlace,
  onSaveCurrentToRecent,
  onOpenImport,
  onOpenTexturePack,
  onOpenCommunity,
  onOpenConverter,
  onOpenDownload,
  onOpenRobloxToBloxd,
  account,
  onOpenAccount,
}) => {
  const [section, setSection] = useState<HomeSection>('home');
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<string>('All');
  const [heroFailed, setHeroFailed] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  const handleSaveClick = () => {
    onSaveCurrentToRecent();
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 2000);
  };

  const categories = ['All', 'Baseplate', 'Nature', 'Architecture', 'Parkour', 'PVP & Arena'];

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const showBaseplateCard = useMemo(() => {
    const matchesCat = category === 'All' || category === 'Baseplate';
    if (!matchesCat) return false;
    if (!normalizedQuery) return true;
    return (
      'blank baseplate'.includes(normalizedQuery) ||
      'empty starter world'.includes(normalizedQuery)
    );
  }, [category, normalizedQuery]);

  const filteredTemplates = useMemo(() => {
    return BLOXD_PREFABS.filter((prefab) => {
      const matchesCat = category === 'All' || prefab.category === category;
      if (!matchesCat) return false;
      if (!normalizedQuery) return true;
      return (
        prefab.name.toLowerCase().includes(normalizedQuery) ||
        prefab.category.toLowerCase().includes(normalizedQuery) ||
        prefab.description.toLowerCase().includes(normalizedQuery) ||
        prefab.tags.some((t) => t.toLowerCase().includes(normalizedQuery))
      );
    });
  }, [category, normalizedQuery]);

  const filteredRecent = useMemo(() => {
    if (!normalizedQuery) return recentPlaces;
    return recentPlaces.filter((p) => p.name.toLowerCase().includes(normalizedQuery));
  }, [recentPlaces, normalizedQuery]);

  const navItems: Array<{ id: HomeSection; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: 'Home', icon: <Home className="w-4 h-4 shrink-0" /> },
    { id: 'templates', label: 'Templates', icon: <LayoutGrid className="w-4 h-4 shrink-0" /> },
    { id: 'recent', label: 'My Experiences', icon: <Clock className="w-4 h-4 shrink-0" /> },
    { id: 'learn', label: 'Learn & Docs', icon: <BookOpen className="w-4 h-4 shrink-0" /> },
  ];

  const sectionHeading =
    section === 'home'
      ? 'Start Page'
      : section === 'templates'
      ? 'Templates'
      : section === 'recent'
      ? 'My Experiences'
      : 'Learn & Docs';

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#121214] text-zinc-100 select-none">
      {/* Left Navigation Sidebar (Roblox Studio Start Page style) */}
      <aside className="w-[232px] shrink-0 bg-[#16161a] border-r border-[#27272a] flex flex-col justify-between">
        <div className="flex flex-col min-h-0">
          {/* Brand Header */}
          <div className="h-14 px-4 flex items-center gap-2.5 border-b border-[#27272a] shrink-0">
            <img
              src="./assets/aistudio/bloxd_studio_logo_9c6320de.png"
              alt="Bloxd Studio"
              className="w-7 h-7 object-contain shrink-0"
              draggable={false}
            />
            <span className="text-[15px] font-semibold tracking-tight text-white whitespace-nowrap">
              Bloxd Studio
            </span>
          </div>

          {/* Primary Create Button */}
          <div className="p-3">
            <button
              type="button"
              onClick={onCreateBlankPlace}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-[#0284c7] hover:bg-[#0369a1] text-white text-sm font-medium transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>New Experience</span>
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="px-2.5 flex flex-col gap-0.5" aria-label="Studio Home Navigation">
            {navItems.map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#27272a] text-white'
                      : 'text-zinc-400 hover:bg-[#1f1f24] hover:text-zinc-100'
                  }`}
                >
                  <span className={active ? 'text-[#38bdf8]' : 'text-zinc-500'}>{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Utility Links & Account */}
        <div className="p-2.5 border-t border-[#27272a] flex flex-col gap-0.5">
          <button
            type="button"
            onClick={onOpenAccount}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium mb-1 transition-colors border ${
              account
                ? 'bg-[#1f1f24] hover:bg-[#27272a] border-[#27272a] text-zinc-100'
                : 'bg-[#0284c7]/15 hover:bg-[#0284c7]/25 border-[#0284c7]/40 text-[#38bdf8]'
            }`}
          >
            <UserCircle2 className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {account ? account.username : 'Sign in (Bloxd username)'}
            </span>
          </button>

          {hasActiveSession && (
            <button
              type="button"
              onClick={onResumeEditor}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-md text-xs font-medium bg-[#1f2937] hover:bg-[#273449] text-[#38bdf8] border border-[#0284c7]/40 mb-1 transition-colors"
            >
              <span className="truncate">Resume {activeWorldName}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          )}
          <button
            type="button"
            onClick={onOpenImport}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium text-zinc-400 hover:bg-[#1f1f24] hover:text-zinc-100 transition-colors whitespace-nowrap"
          >
            <FolderOpen className="w-4 h-4 text-zinc-500 shrink-0" />
            <span>Open from File</span>
          </button>
          <button
            type="button"
            onClick={onOpenTexturePack}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium text-zinc-400 hover:bg-[#1f1f24] hover:text-zinc-100 transition-colors whitespace-nowrap"
          >
            <ImageIcon className="w-4 h-4 text-zinc-500 shrink-0" />
            <span>Textures & Shaders</span>
          </button>
          {onOpenRobloxToBloxd && (
            <button
              type="button"
              onClick={onOpenRobloxToBloxd}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium text-emerald-400 hover:bg-[#1f1f24] hover:text-emerald-300 transition-colors whitespace-nowrap"
            >
              <ArrowRightLeft className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Roblox → Bloxd</span>
            </button>
          )}
          {!isDesktopApp() && onOpenDownload && (
            <button
              type="button"
              onClick={onOpenDownload}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium text-[#38bdf8] hover:bg-[#1f1f24] hover:text-white transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4 text-[#38bdf8] shrink-0" />
              <span>Download Desktop App</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#121214]">
        {/* Top Bar */}
        <header className="h-14 shrink-0 px-6 border-b border-[#27272a] bg-[#141418] flex items-center justify-between gap-8">
          <h1 className="text-base font-semibold text-white whitespace-nowrap shrink-0">
            {sectionHeading}
          </h1>

          <div className="flex items-center gap-3 min-w-0 flex-1 max-w-md justify-end">
            {section !== 'learn' && (
              <div className="relative flex-1 max-w-xs">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search templates or places"
                  aria-label="Search templates or places"
                  className="w-full bg-[#18181b] border border-[#27272a] focus:border-[#0284c7] rounded-md pl-8 pr-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 outline-none transition-colors"
                />
              </div>
            )}

            <button
              type="button"
              onClick={hasActiveSession ? onResumeEditor : onCreateBlankPlace}
              className="px-4 py-1.5 rounded-md bg-[#27272a] hover:bg-[#323238] text-zinc-100 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              {hasActiveSession ? 'Open Editor' : 'Open Baseplate'}
            </button>
          </div>
        </header>

        {/* Scrollable Content */}
        <main className="flex-1 overflow-y-auto px-6 py-6 lg:px-8">
          <div className="max-w-[1200px] mx-auto flex flex-col gap-8">
            {/* ==================== HOME SECTION ==================== */}
            {section === 'home' && (
              <>
                {/* Hero Banner */}
                <section className="relative w-full min-h-[260px] lg:min-h-[300px] rounded-xl overflow-hidden border border-[#27272a] bg-[#18181b] flex items-end">
                  {!heroFailed ? (
                    <img
                      src={heroMeadowImg}
                      alt="Bloxd Studio sunlit voxel meadow world"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroFailed(true)}
                      className="absolute inset-0 w-full h-full object-cover object-center"
                    />
                  ) : (
                    <div className="absolute inset-0 bg-gradient-to-br from-[#1e293b] via-[#18181b] to-[#121214]" />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-r from-[#0e0f12]/92 via-[#0e0f12]/70 to-[#0e0f12]/15" />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0e0f12]/80 via-transparent to-transparent" />

                  <div className="relative z-10 p-6 lg:p-8 max-w-xl flex flex-col gap-3">
                    <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
                      Build, script, and export Bloxd.io worlds
                    </h2>
                    <p className="text-sm text-zinc-300 leading-relaxed max-w-md">
                      Start from a blank baseplate, pick a playable voxel template, or import .bx, .glb, .obj, and .rblx files right into your workspace.
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => onOpenTemplate(BLOXD_PREFABS[0])}
                        className="px-4 py-2 rounded-md bg-[#0284c7] hover:bg-[#0369a1] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
                      >
                        Open Meadow Starter
                      </button>
                      <button
                        type="button"
                        onClick={onOpenImport}
                        className="px-4 py-2 rounded-md bg-[#18181b]/90 hover:bg-[#27272a] border border-zinc-600/60 text-zinc-100 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
                      >
                        Import World or Model
                      </button>
                    </div>
                  </div>
                </section>

                {/* Templates Row */}
                <section className="flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h2 className="text-lg font-semibold text-white">Start from a Template</h2>
                      <p className="text-xs text-zinc-400">
                        Choose a baseplate or ready-to-edit Bloxd.io starter world.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSection('templates')}
                      className="text-xs font-medium text-[#38bdf8] hover:text-[#7dd3fc] transition-colors whitespace-nowrap shrink-0"
                    >
                      View all templates
                    </button>
                  </div>

                  {/* Category Segmented Filter */}
                  <div className="flex items-center gap-1 p-1 bg-[#18181b] border border-[#27272a] rounded-lg w-fit overflow-x-auto max-w-full">
                    {categories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          category === cat
                            ? 'bg-[#27272a] text-white'
                            : 'text-zinc-400 hover:text-zinc-100'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {showBaseplateCard && (
                      <TemplateCard
                        title="Blank Baseplate"
                        subtitle="Empty sunlit grid ready for custom builds and scripts."
                        meta="Baseplate · Empty · Spawn at 0, 1, 0"
                        isBaseplate
                        onClick={onCreateBlankPlace}
                      />
                    )}
                    {filteredTemplates.map((prefab) => (
                      <TemplateCard
                        key={prefab.id}
                        title={prefab.name}
                        subtitle={prefab.description}
                        meta={`${prefab.category} · ${prefab.dimensions.width}×${prefab.dimensions.height}×${prefab.dimensions.depth} · ${prefab.blockCount.toLocaleString()} blocks`}
                        image={TEMPLATE_IMAGES[prefab.id]}
                        onClick={() => onOpenTemplate(prefab)}
                      />
                    ))}
                  </div>

                  {!showBaseplateCard && filteredTemplates.length === 0 && (
                    <div className="py-10 text-center bg-[#18181b] border border-[#27272a] rounded-lg">
                      <p className="text-sm text-zinc-300">No templates match “{searchQuery}”.</p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setCategory('All');
                        }}
                        className="mt-3 px-4 py-1.5 rounded-md bg-[#27272a] hover:bg-[#323238] text-xs font-medium text-white transition-colors"
                      >
                        Reset Filters
                      </button>
                    </div>
                  )}
                </section>

                {/* Recent Experiences */}
                <section className="flex flex-col gap-4 pb-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h2 className="text-lg font-semibold text-white">Recent Experiences</h2>
                      <p className="text-xs text-zinc-400">
                        Saved automatically in your browser when you build or switch places.
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      {hasActiveSession && (
                        <button
                          type="button"
                          onClick={handleSaveClick}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#18181b] hover:bg-[#27272a] border border-[#27272a] text-xs font-medium text-zinc-200 transition-colors whitespace-nowrap"
                        >
                          <Save className="w-3.5 h-3.5 text-[#38bdf8]" />
                          <span>{justSaved ? 'Saved' : 'Save Current Place'}</span>
                        </button>
                      )}
                      {recentPlaces.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSection('recent')}
                          className="text-xs font-medium text-[#38bdf8] hover:text-[#7dd3fc] transition-colors whitespace-nowrap"
                        >
                          View all
                        </button>
                      )}
                    </div>
                  </div>

                  {filteredRecent.length === 0 ? (
                    <div className="p-8 rounded-lg border border-[#27272a] bg-[#18181b] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                      <div className="flex flex-col gap-1">
                        <div className="text-sm font-medium text-zinc-100">
                          {recentPlaces.length === 0
                            ? 'No saved experiences yet'
                            : `No saved experiences match “${searchQuery}”`}
                        </div>
                        <p className="text-xs text-zinc-400">
                          Open a template, start a blank baseplate, or import a .bx file to keep it here.
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={onCreateBlankPlace}
                          className="px-4 py-2 rounded-md bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-medium transition-colors whitespace-nowrap"
                        >
                          Create Place
                        </button>
                        <button
                          type="button"
                          onClick={onOpenImport}
                          className="px-4 py-2 rounded-md bg-[#27272a] hover:bg-[#323238] text-zinc-100 text-xs font-medium transition-colors whitespace-nowrap"
                        >
                          Import File
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                      {filteredRecent.slice(0, 4).map((place) => (
                        <div
                          key={place.id}
                          className="group relative flex flex-col bg-[#18181b] hover:bg-[#1f1f24] border border-[#27272a] hover:border-[#3f3f46] rounded-lg overflow-hidden transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => onOpenRecentPlace(place.id)}
                            className="text-left flex flex-col flex-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8]"
                          >
                            <div className="aspect-[4/3] w-full bg-[#121214] overflow-hidden">
                              <MediaThumb
                                src={place.templateId ? TEMPLATE_IMAGES[place.templateId] : undefined}
                                alt={place.name}
                                fallbackTitle={place.name}
                                isBaseplate={!place.templateId}
                              />
                            </div>
                            <div className="p-3.5 flex flex-col gap-1 min-w-0">
                              <div className="text-sm font-semibold text-zinc-100 truncate">
                                {place.name}
                              </div>
                              <div className="text-[11px] text-zinc-400 tabular-nums truncate">
                                {place.blockCount.toLocaleString()} blocks · {place.scriptCount} scripts ·{' '}
                                {formatRelativeTime(place.updatedAt)}
                              </div>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteRecentPlace(place.id)}
                            title={`Remove ${place.name}`}
                            aria-label={`Remove ${place.name}`}
                            className="absolute top-2 right-2 p-1.5 rounded-md bg-black/65 hover:bg-rose-900/90 text-zinc-300 hover:text-white opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}

            {/* ==================== TEMPLATES SECTION ==================== */}
            {section === 'templates' && (
              <section className="flex flex-col gap-5 pb-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-semibold text-white">All Templates</h2>
                    <p className="text-xs text-zinc-400">
                      Every template opens directly in the 3D viewport with full editing and Bloxd.io script support.
                    </p>
                  </div>
                  <div className="flex items-center gap-1 p-1 bg-[#18181b] border border-[#27272a] rounded-lg overflow-x-auto max-w-full">
                    {categories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          category === cat
                            ? 'bg-[#27272a] text-white'
                            : 'text-zinc-400 hover:text-zinc-100'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {showBaseplateCard && (
                    <TemplateCard
                      title="Blank Baseplate"
                      subtitle="Start with an open voxel grid and default spawn point."
                      meta="Baseplate · Empty · Spawn at 0, 1, 0"
                      isBaseplate
                      onClick={onCreateBlankPlace}
                    />
                  )}
                  {filteredTemplates.map((prefab) => (
                    <TemplateCard
                      key={prefab.id}
                      title={prefab.name}
                      subtitle={prefab.description}
                      meta={`${prefab.category} · ${prefab.dimensions.width}×${prefab.dimensions.height}×${prefab.dimensions.depth} · ${prefab.blockCount.toLocaleString()} blocks`}
                      image={TEMPLATE_IMAGES[prefab.id]}
                      onClick={() => onOpenTemplate(prefab)}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* ==================== RECENT SECTION ==================== */}
            {section === 'recent' && (
              <section className="flex flex-col gap-5 pb-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-semibold text-white">My Experiences</h2>
                    <p className="text-xs text-zinc-400">
                      Current workspace: {activeWorldName} · {activeBlockCount.toLocaleString()} blocks ·{' '}
                      {activeScriptCount} scripts
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {hasActiveSession && (
                      <button
                        type="button"
                        onClick={handleSaveClick}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#27272a] hover:bg-[#323238] text-zinc-100 text-xs font-medium transition-colors whitespace-nowrap"
                      >
                        <Save className="w-3.5 h-3.5 text-[#38bdf8]" />
                        <span>{justSaved ? 'Saved' : 'Save Current'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onOpenImport}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-medium transition-colors whitespace-nowrap"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>Import File</span>
                    </button>
                  </div>
                </div>

                {filteredRecent.length === 0 ? (
                  <div className="p-10 rounded-lg border border-[#27272a] bg-[#18181b] text-center flex flex-col items-center gap-3">
                    <Clock className="w-6 h-6 text-zinc-500" />
                    <div className="text-sm font-medium text-zinc-200">
                      {recentPlaces.length === 0
                        ? 'Your saved places will appear here'
                        : `No saved places match “${searchQuery}”`}
                    </div>
                    <p className="text-xs text-zinc-400 max-w-sm">
                      Save your current build or open any starter template to store snapshots locally in your browser.
                    </p>
                    <button
                      type="button"
                      onClick={onCreateBlankPlace}
                      className="mt-1 px-4 py-2 rounded-md bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-medium transition-colors"
                    >
                      Start Blank Baseplate
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {filteredRecent.map((place) => (
                      <div
                        key={place.id}
                        className="group relative flex flex-col bg-[#18181b] hover:bg-[#1f1f24] border border-[#27272a] hover:border-[#3f3f46] rounded-lg overflow-hidden transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenRecentPlace(place.id)}
                          className="text-left flex flex-col flex-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8]"
                        >
                          <div className="aspect-[4/3] w-full bg-[#121214] overflow-hidden">
                            <MediaThumb
                              src={place.templateId ? TEMPLATE_IMAGES[place.templateId] : undefined}
                              alt={place.name}
                              fallbackTitle={place.name}
                              isBaseplate={!place.templateId}
                            />
                          </div>
                          <div className="p-4 flex flex-col gap-1">
                            <div className="text-sm font-semibold text-zinc-100 truncate">
                              {place.name}
                            </div>
                            <div className="text-xs text-zinc-400 tabular-nums">
                              {place.blockCount.toLocaleString()} blocks · {place.scriptCount} scripts ·{' '}
                              {formatRelativeTime(place.updatedAt)}
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteRecentPlace(place.id)}
                          title={`Remove ${place.name}`}
                          aria-label={`Remove ${place.name}`}
                          className="absolute top-2.5 right-2.5 p-1.5 rounded-md bg-black/65 hover:bg-rose-900/90 text-zinc-300 hover:text-white opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* ==================== LEARN & DOCS SECTION ==================== */}
            {section === 'learn' && (
              <section className="flex flex-col gap-5 pb-6">
                <div>
                  <h2 className="text-xl font-semibold text-white">Learn Bloxd Studio</h2>
                  <p className="text-xs text-zinc-400">
                    Quick actions to explore building tools, official Bloxd.io script presets, texture packs, and exports.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-5 rounded-lg bg-[#18181b] border border-[#27272a] flex flex-col justify-between gap-4">
                    <div className="flex flex-col gap-2">
                      <Code2 className="w-5 h-5 text-[#38bdf8]" />
                      <h3 className="text-sm font-semibold text-white">
                        UI Options, Entity Settings & Alt Actions
                      </h3>
                      <p className="text-xs text-zinc-400 leading-relaxed">
                        Insert ready-to-run Bloxd.io scripts for customButtons, middleTextTop/Upper/Lower, RightInfoText, nameTagInfo, interactionPrompt, and alt-action callbacks from the Explorer + menu.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={hasActiveSession ? onResumeEditor : onCreateBlankPlace}
                      className="w-fit px-4 py-2 rounded-md bg-[#27272a] hover:bg-[#323238] text-xs font-medium text-white transition-colors"
                    >
                      Open Script Workspace
                    </button>
                  </div>

                  <div className="p-5 rounded-lg bg-[#18181b] border border-[#27272a] flex flex-col justify-between gap-4">
                    <div className="flex flex-col gap-2">
                      <ImageIcon className="w-5 h-5 text-[#38bdf8]" />
                      <h3 className="text-sm font-semibold text-white">
                        Texture Packs, Skyboxes & Shader Packs
                      </h3>
                      <p className="text-xs text-zinc-400 leading-relaxed">
                        Import a folder or .zip pack to replace block textures, swap equirectangular or cubemap skyboxes, and adjust fog, lighting, brightness, contrast, and saturation.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onOpenTexturePack}
                      className="w-fit px-4 py-2 rounded-md bg-[#27272a] hover:bg-[#323238] text-xs font-medium text-white transition-colors"
                    >
                      Open Pack Manager
                    </button>
                  </div>

                  <div className="p-5 rounded-lg bg-[#18181b] border border-[#27272a] flex flex-col justify-between gap-4">
                    <div className="flex flex-col gap-2">
                      <ArrowRightLeft className="w-5 h-5 text-[#38bdf8]" />
                      <h3 className="text-sm font-semibold text-white">
                        Export .bx & Convert to Bloxd Files
                      </h3>
                      <p className="text-xs text-zinc-400 leading-relaxed">
                        Save your full project as .bx (blocks, folders, and scripts) or convert straight into a clean .bloxdschem build plus index.js and script files.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onOpenConverter}
                      className="w-fit px-4 py-2 rounded-md bg-[#27272a] hover:bg-[#323238] text-xs font-medium text-white transition-colors"
                    >
                      Open Converter
                    </button>
                  </div>

                  <div className="p-5 rounded-lg bg-[#18181b] border border-[#27272a] flex flex-col justify-between gap-4">
                    <div className="flex flex-col gap-2">
                      <Globe2 className="w-5 h-5 text-[#38bdf8]" />
                      <h3 className="text-sm font-semibold text-white">
                        Import 3D Models & Community Builds
                      </h3>
                      <p className="text-xs text-zinc-400 leading-relaxed">
                        Bring in .glb, .gltf, .obj, or .rblx/.rbxlx worlds and voxelize them directly onto your Bloxd world, or browse ready-made community builds.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onOpenCommunity}
                      className="w-fit px-4 py-2 rounded-md bg-[#27272a] hover:bg-[#323238] text-xs font-medium text-white transition-colors"
                    >
                      Browse Gallery
                    </button>
                  </div>
                </div>
              </section>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};
