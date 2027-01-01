import { useCallback, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Bookmark, Eye, Star } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { useStore } from '../lib/store';
import { fmtNum, GENRE_FA, type Comic, type User } from '../lib/types';
import { AW_LOGO } from '../assets/awLogo';

export { AW_LOGO };

type AnchoredDropdownProps = {
  anchorRef: RefObject<HTMLElement>; open: boolean; onClose: () => void; children: ReactNode;
  maxHeight?: number; minWidth?: number; panelWidth?: number; align?: 'start'|'center'|'end';
  panelClassName?: string; role?: string; ariaLabel?: string;
};
export function AnchoredDropdown({anchorRef,open,onClose,children,maxHeight=288,minWidth=160,panelWidth,align='start',panelClassName='glass border border-aw-purple/25',role,ariaLabel}:AnchoredDropdownProps) {
  const panelRef=useRef<HTMLDivElement>(null);
  const [pos,setPos]=useState<{top:number;left:number;width:number;maxHeight:number;direction:'ltr'|'rtl';origin:'top'|'bottom'}|null>(null);
  useLayoutEffect(()=>{
    if(!open){setPos(null);return;}
    const update=()=>{
      const anchor=anchorRef.current,panel=panelRef.current;if(!anchor||!panel)return;
      const r=anchor.getBoundingClientRect(),vw=document.documentElement.clientWidth||window.innerWidth,vh=window.innerHeight,margin=12,gap=8;
      const rtl=window.getComputedStyle(anchor).direction==='rtl';
      const width=Math.min(panelWidth??Math.max(r.width,minWidth),Math.max(0,vw-margin*2));
      let left=r.left;if(align==='center')left=r.left+(r.width-width)/2;if(align==='end')left=rtl?r.left:r.right-width;if(align==='start'&&rtl)left=r.right-width;
      left=Math.max(margin,Math.min(left,vw-width-margin));panel.style.width=String(width)+'px';panel.style.maxHeight=String(maxHeight)+'px';
      const wanted=Math.min(maxHeight,Math.max(80,panel.scrollHeight)),below=Math.max(0,vh-r.bottom-gap-margin),above=Math.max(0,r.top-gap-margin);
      const down=below>=Math.min(wanted,160)||below>=above,available=down?below:above,fit=Math.max(80,Math.min(maxHeight,available));
      setPos({top:down?Math.min(r.bottom+gap,vh-margin-fit):Math.max(margin,r.top-gap-fit),left,width,maxHeight:fit,direction:rtl?'rtl':'ltr',origin:down?'top':'bottom'});
    };
    update();let frame=0;const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(update);};
    const outside=(e:PointerEvent)=>{const t=e.target as Node;if(anchorRef.current?.contains(t)||panelRef.current?.contains(t))return;onClose();};
    const esc=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();onClose();}};
    document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',esc);
    window.addEventListener('resize',schedule);window.addEventListener('scroll',schedule,true);
    window.visualViewport?.addEventListener('resize',schedule);window.visualViewport?.addEventListener('scroll',schedule);
    return()=>{cancelAnimationFrame(frame);document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',esc);window.removeEventListener('resize',schedule);window.removeEventListener('scroll',schedule,true);window.visualViewport?.removeEventListener('resize',schedule);window.visualViewport?.removeEventListener('scroll',schedule);};
  },[open,anchorRef,onClose,maxHeight,minWidth,panelWidth,align]);
  if(!open)return null;
  return createPortal(<div ref={panelRef} role={role} aria-label={ariaLabel}
    className={'fixed z-[10000] rounded-2xl p-1.5 shadow-2xl overflow-y-auto overscroll-contain transition-opacity duration-150 '+panelClassName+' '+(pos?'opacity-100':'opacity-0 pointer-events-none')}
    style={{top:pos?.top??0,left:pos?.left??0,width:pos?.width??0,maxHeight:pos?.maxHeight??maxHeight,direction:pos?.direction??'inherit',transformOrigin:pos?.origin??'top',visibility:pos?'visible':'hidden'}}>{children}</div>,document.body);
}
export function FancySelect({value,onChange,options,className='',ariaLabel,disabled}:{value:string;onChange:(v:string)=>void;options:{value:string;label:string}[];className?:string;ariaLabel?:string;disabled?:boolean}) {
  const [open,setOpen]=useState(false);const triggerRef=useRef<HTMLButtonElement>(null);const close=useCallback(()=>setOpen(false),[]);
  const current=options.find(o=>o.value===value)||options[0];
  return <div className={'relative '+className}>
    <button ref={triggerRef} type="button" disabled={disabled} aria-label={ariaLabel} aria-haspopup="listbox" aria-expanded={open} onClick={()=>setOpen(v=>!v)} className="field w-full flex items-center justify-between gap-2 cursor-pointer disabled:opacity-50">
      <span className="truncate">{current?.label}</span><span className={'shrink-0 transition-transform duration-300 '+(open?'rotate-180':'')}>▾</span>
    </button>
    <AnchoredDropdown anchorRef={triggerRef} open={open} onClose={close} maxHeight={288} minWidth={160} role="listbox" ariaLabel={ariaLabel}>
      {options.map(o=><button key={o.value} type="button" role="option" aria-selected={value===o.value} onClick={()=>{onChange(o.value);setOpen(false);}}
        className={'w-full text-start px-4 min-h-11 py-2.5 rounded-xl font-bold transition-all duration-200 hover:translate-x-1 hover:scale-[1.02] hover:bg-aw-purple/25 hover:shadow-glow '+(value===o.value?'grad-btn text-white':'text-aw-muted hover:text-white')}>{o.label}</button>)}
    </AnchoredDropdown>
  </div>;
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5 shrink-0" aria-label="Anime World home">
      <img src={AW_LOGO} alt="ANIME WORLD official mascot"
        className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl object-contain bg-black shadow-glow border border-aw-purple/40" />
      {!compact && (
        <span className="leading-none">
          <span className="block font-black tracking-wide text-[15px]">ANIME <span className="grad-text">WORLD</span></span>
          <span className="hidden sm:block text-[9px] tracking-[.22em] text-aw-muted mt-0.5">ENTER YOUR NEXT WORLD</span>
        </span>
      )}
    </Link>
  );
}

/** Generated gradient cover art (demo catalog / comics without an uploaded cover). */
export function Cover({ comic, className = '' }: { comic: Comic; className?: string }) {
  const { lang } = useI18n();
  if (comic.coverUrl)
    return <img src={comic.coverUrl} alt={comic.title} loading="lazy" className={`object-cover ${className}`} />;
  const h = comic.hue;
  const title = lang === 'fa' ? comic.titleFa : comic.title;
  return (
    <div
      className={`relative overflow-hidden ${className}`}
      style={{ background: `linear-gradient(160deg, hsl(${h} 85% 32%), hsl(${(h + 60) % 360} 80% 18%) 55%, #100d1d)` }}
      role="img" aria-label={comic.title}
    >
      <svg className="absolute inset-0 w-full h-full opacity-60" viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice">
        <circle cx={150 + (h % 40)} cy="60" r="46" fill={`hsl(${h} 95% 70%)`} opacity=".35" />
        <circle cx="36" cy="96" r="4" fill="#fff" opacity=".9" />
        <circle cx="168" cy="150" r="3" fill="#fff" opacity=".7" />
        <circle cx="70" cy="40" r="2.5" fill="#22d3ee" />
        <path d={`M0 300 L70 ${150 + (h % 60)} L120 230 L170 ${120 + (h % 50)} L200 190 L200 300 Z`} fill="#080710" opacity=".55" />
        <path d="M0 300 L50 210 L110 262 L160 196 L200 244 L200 300 Z" fill="#080710" opacity=".8" />
      </svg>
      <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/85 via-black/35 to-transparent">
        <div className="text-[10px] font-bold tracking-[.2em] text-aw-cyan uppercase">{comic.type}</div>
        <div className="font-extrabold leading-snug text-[15px] drop-shadow">{title}</div>
        <div className="text-[11px] text-white/70 mt-0.5">{comic.author}</div>
      </div>
    </div>
  );
}

export function StatusBadge({ status }: { status: Comic['status'] }) {
  const { t } = useI18n();
  const color = status === 'ongoing' ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
    : status === 'completed' ? 'bg-sky-500/20 text-sky-300 border-sky-400/40'
    : 'bg-amber-500/20 text-amber-300 border-amber-400/40';
  return <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${color}`}>{t(status)}</span>;
}

export function Avatar({ user, size = 36 }: { user: Pick<User, 'displayName' | 'avatarHue' | 'avatarUrl'>; size?: number }) {
  if (user.avatarUrl) return <img src={user.avatarUrl} alt={user.displayName} className="rounded-full object-cover shrink-0 border border-white/20" style={{ width: size, height: size }} />;
  return (
    <span
      className="grid place-items-center rounded-full font-black text-white shrink-0 border border-white/20"
      style={{
        width: size, height: size, fontSize: size * 0.42,
        background: `linear-gradient(140deg, hsl(${user.avatarHue} 85% 55%), hsl(${(user.avatarHue + 70) % 360} 85% 40%))`,
      }}
      aria-hidden
    >
      {user.displayName.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function ComicCard({ comic, compact = false }: { comic: Comic; compact?: boolean }) {
  const { lang, t } = useI18n();
  const { user, db, toggleLibrary, latestChapter } = useStore();
  const inLib = user && db.library.some((e) => e.userId === user.id && e.comicId === comic.id);
  const latest = latestChapter(comic.id);
  const title = lang === 'fa' ? comic.titleFa : comic.title;
  return (
    <motion.div whileHover={{ y: -4 }} transition={{ type: 'spring', stiffness: 300, damping: 22 }} className="relative group">
      <Link to={`/comic/${comic.slug}`} className="block">
        <div className="relative rounded-2xl overflow-hidden shadow-card card-hover">
          <Cover comic={comic} className="w-full aspect-[2/3]" />
          <span className="absolute top-2 start-2"><StatusBadge status={comic.status} /></span>
          {comic.rating > 0 && (
            <span className="absolute top-2 end-2 flex items-center gap-1 text-[11px] font-bold bg-black/60 backdrop-blur px-2 py-0.5 rounded-full">
              <Star size={11} className="text-amber-300 fill-amber-300" />{comic.rating.toFixed(1)}
            </span>
          )}
        </div>
        {!compact && (
          <div className="pt-2.5 px-0.5">
            <div className="font-bold text-sm leading-snug line-clamp-1 group-hover:text-aw-purple transition">{title}</div>
            <div className="flex items-center gap-2 text-[11px] text-aw-muted mt-1">
              <span className="uppercase font-semibold">{comic.type}</span>
              {latest && <span>{t('chapter')} {latest.number}</span>}
              <span className="flex items-center gap-0.5"><Eye size={11} />{fmtNum(comic.views)}</span>
            </div>
            <div className="text-[11px] text-aw-muted/80 line-clamp-1 mt-0.5">
              {comic.genres.map((g) => (lang === 'fa' ? GENRE_FA[g] || g : g)).join(' · ')}
            </div>
          </div>
        )}
      </Link>
      {user && (
        <button
          onClick={() => toggleLibrary(comic.id)}
          aria-label={t(inLib ? 'inLibrary' : 'addLibrary')}
          className={`absolute top-2 start-2 grid place-items-center min-w-10 min-h-10 rounded-full backdrop-blur border transition ${
            inLib ? 'grad-btn text-white border-transparent' : 'bg-black/55 text-white/85 border-white/20 lg:opacity-0 lg:group-hover:opacity-100'
          }`}
        >
          <Bookmark size={14} className={inLib ? 'fill-white' : ''} />
        </button>
      )}
    </motion.div>
  );
}

export function SectionRow({ title, comics, href }: { title: string; comics: Comic[]; href?: string }) {
  const { t } = useI18n();
  if (!comics.length) return null;
  return (
    <section className="mt-8 md:mt-10 min-w-0">
      <div className="flex items-end justify-between mb-4">
        <h2 className="section-title flex items-center gap-2 min-w-0">
          <span className="w-1.5 h-6 rounded-full grad-btn inline-block" />{title}
        </h2>
        {href && <Link to={href} className="text-sm text-aw-purple hover:text-aw-pink transition font-semibold">{t('explore')} ←</Link>}
      </div>
      <div className="flex gap-4 overflow-x-auto no-scrollbar pb-2 snap-x">
        {comics.map((c) => (
          <div key={c.id} className="w-[clamp(128px,40vw,172px)] shrink-0 snap-start"><ComicCard comic={c} /></div>
        ))}
      </div>
    </section>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="glass rounded-3xl py-14 px-6 text-center">
      <img src={AW_LOGO} alt="ANIME WORLD" className="w-24 h-24 rounded-3xl object-contain bg-black mx-auto mb-4 shadow-glow" />
      <div className="font-bold text-lg">{title}</div>
      {hint && <p className="text-aw-muted text-sm mt-1">{hint}</p>}
    </div>
  );
}

export function GenreChips({ genres }: { genres: string[] }) {
  const { lang } = useI18n();
  return (
    <div className="flex flex-wrap gap-1.5">
      {genres.map((g) => (
        <Link key={g} to={`/explore?genre=${encodeURIComponent(g)}`} className="chip">
          {lang === 'fa' ? GENRE_FA[g] || g : g}
        </Link>
      ))}
    </div>
  );
}

/** Generated demo chapter page (SVG panel art) for awpage:// URLs. */
export function PageArt({ url, className = '' }: { url: string; className?: string }) {
  const m = url.match(/^awpage:\/\/(\d+)\/(\d+)\/(\d+)\/(\d+)$/);
  if (!m) return <img src={url} alt="" loading="lazy" className={className} />;
  const [, hueS, chS, pageS] = m;
  const hue = Number(hueS); const ch = Number(chS); const page = Number(pageS);
  const seed = hue + ch * 37 + page * 91;
  const cx = 120 + (seed % 560); const cy = 140 + (seed % 260);
  return (
    <svg viewBox="0 0 800 1100" className={className} role="img" aria-label={`Chapter ${ch} page ${page}`}>
      <defs>
        <linearGradient id={`pg${seed}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={`hsl(${hue} 70% 26%)`} />
          <stop offset=".55" stopColor={`hsl(${(hue + 50) % 360} 65% 16%)`} />
          <stop offset="1" stopColor="#0b0817" />
        </linearGradient>
      </defs>
      <rect width="800" height="1100" fill={`url(#pg${seed})`} />
      <circle cx={cx} cy={cy} r={90 + (seed % 70)} fill={`hsl(${hue} 95% 72%)`} opacity=".5" />
      {Array.from({ length: 26 }, (_, i) => (
        <circle key={i} cx={(seed * (i + 3) * 53) % 800} cy={(seed * (i + 5) * 97) % 620} r={1.6 + (i % 3)} fill="#fff" opacity={.35 + (i % 5) / 8} />
      ))}
      <path d={`M0 1100 L180 ${640 + (seed % 120)} L360 880 L540 ${580 + (seed % 140)} L800 860 L800 1100 Z`} fill="#080710" opacity=".75" />
      <path d={`M0 1100 L240 820 L470 980 L640 780 L800 940 L800 1100 Z`} fill="#05040c" />
      <ellipse cx={400 + ((seed % 160) - 80)} cy="905" rx="46" ry="120" fill="#000" opacity=".85" />
      <circle cx={400 + ((seed % 160) - 80)} cy="762" r="34" fill="#000" opacity=".85" />
      <rect x="46" y="46" width="708" height="150" rx="18" fill="#fff" opacity=".92" />
      <text x="400" y="112" textAnchor="middle" fontFamily="Arial" fontWeight="800" fontSize="34" fill="#181329">
        ANIME WORLD · DEMO PAGE
      </text>
      <text x="400" y="160" textAnchor="middle" fontFamily="Arial" fontSize="27" fill="#4b4365">
        Chapter {ch} — Page {page}
      </text>
      <text x="400" y="1046" textAnchor="middle" fontFamily="Arial" fontSize="24" fill="#aaa2ba">
        Upload real pages from the Admin panel
      </text>
    </svg>
  );
}
