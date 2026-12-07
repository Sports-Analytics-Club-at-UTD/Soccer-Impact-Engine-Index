import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import PlayerSheet from "./PlayerSheet.jsx";
import { displayOverall } from "../lib/foundationPlayers.js";
import { useMediaQuery, useTilt } from "../lib/hooks.js";
import { search } from "../lib/search.js";
import { createSpring } from "../lib/motion.js";
import { scrollToElement } from "../lib/scrolling.js";
import { directoryPage } from "../lib/directoryPage.js";
import PlayerCard from "./PlayerCard.jsx";
import { IconClose, IconSearch, Photo, SectionHead } from "./ui.jsx";

const POSITIONS = ["CB", "DM"]; // GK intentionally excluded

function Highlight({ text, q }) {
  const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (i < 0) return text;
  return (<>{text.slice(0, i)}<mark>{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length)}</>);
}

function TopCard({ p, rank, onPick, on }) {
  const tilt = useTilt({ max: 3, scale: 1.01 });
  return (
    <button type="button" {...tilt} onClick={(e) => onPick(p, e.currentTarget)}
            className={`tilt sheen card-surface angular-sm top-card ${on ? "on" : ""}`}>
      <span className="rank display" aria-hidden="true">{rank}</span>
      <div className="row">
        <Photo src={p.photo} label={p.photo ? `${p.name} portrait` : "Player photo"} className="sm" />
        <div className="mono t10 up c2">#{rank} · {p.position === 'DM' ? 'MID' : p.position}</div>
      </div>
      <div className="name display">{p.name}</div>
      <div className="meta">
        <span>{p.team} · {p.archetype.name}</span>
        <span className="meta-secondary">
          {p.archetype.tier && <span className={`leader-tier mono ${p.archetype.tier === "+" ? "gold" : "silver"}`}>{p.archetype.tier === "+" ? "Gold" : "Silver"}</span>}
          {p.archetypes?.length > 1 && <span>+{p.archetypes.length - 1} more</span>}
        </span>
      </div>
      <div className="ovr">
        <div className="ovr-num display">{displayOverall(p.ovr)}</div>
        <div className="mono t9 up dim">Overall rating</div>
      </div>
    </button>
  );
}

function LoadingPlayers() {
  return <div className="search-loading">
    <p role="status" className="sr-only">Loading player ratings…</p>
    <div aria-hidden="true">
      <div className="search-controls loading-controls">
        <div className="skeleton-line" /><div className="loading-input" /><div className="loading-position" />
      </div>
      <div className="sub-label mono t10 up">Top 3</div>
      <div className="top3">{[0, 1, 2].map((slot) => <div key={slot} className="loading-player-card card-surface angular-sm">
        <div className="loading-portrait" /><div className="skeleton-line" /><div className="skeleton-line short" />
      </div>)}</div>
      <div className="search-grid">
        <div className="loading-directory"><div className="loading-directory-heading skeleton-line" />
          {[0, 1, 2, 3, 4, 5].map((row) => <div key={row} className="loading-directory-row"><div className="skeleton-line" /></div>)}
          <div className="loading-directory-footer" />
        </div>
        <div className="card-col"><div className="loading-profile card-surface angular" /></div>
      </div>
    </div>
  </div>;
}

export default function Search({ players = [], loaded = false, error = "", onRetry }) {
  const [pos, setPos] = useState("CB");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(-1);
  const [selected, setSelected] = useState(null);
  const [page, setPage] = useState(1);
  const isMobile = useMediaQuery("(max-width: 959px)");
  const inputRef = useRef(null);
  const positionToggleRef = useRef(null);
  const positionSpring = useRef(null);
  const profileRef = useRef(null);
  const selectionTransition = useRef(null);
  const selectionVersion = useRef(0);
  const playerTrigger = useRef(null);
  const closePlayer = () => {
    ++selectionVersion.current;
    selectionTransition.current?.skipTransition();
    setSelected(null);
  };
  const dismissDesktopProfile = () => {
    const trigger = playerTrigger.current?.isConnected ? playerTrigger.current : inputRef.current;
    flushSync(() => {
      closePlayer();
      trigger?.focus({ preventScroll: true });
      setOpen(false);
    });
    scrollToElement(trigger);
  };
  useEffect(() => () => {
    ++selectionVersion.current;
    selectionTransition.current?.skipTransition();
  }, []);


  const ranked = useMemo(
    () => players.filter((p) => p.position === pos).sort((a, b) => Number(b.ranked === true) - Number(a.ranked === true) || (b.ovr ?? -1) - (a.ovr ?? -1)),
    [pos, players]
  );
  const top3 = ranked.filter((p) => p.ranked).slice(0, 3);
  const { pageCount, currentPage, pageStart, directory } = directoryPage(ranked, page);
  useEffect(() => { setPage(1); }, [pos, players]);
  const { matches, didYouMean } = useMemo(() => search(q, players), [q, players]);
  useEffect(() => {
    if (!positionToggleRef.current) return;
    const spring = createSpring(pos === "DM" ? 100 : 0, (value) => {
      positionToggleRef.current?.style.setProperty("--toggle-shift", `${value}%`);
    });
    spring.set(pos === "DM" ? 100 : 0);
    positionSpring.current = spring;
    return () => { spring.stop(); positionSpring.current = null; };
  }, [loaded, error]);
  useEffect(() => { positionSpring.current?.to(pos === "DM" ? 100 : 0); }, [pos, loaded, error]);

  const switchPosition = (position) => {
    setPos(position);
    setPage(1);
    setQ("");
    closePlayer();
    setOpen(false);
    setHi(-1);
  };

  const pick = (p, trigger = inputRef.current) => {
    const version = ++selectionVersion.current;
    const update = () => {
      if (version !== selectionVersion.current) return;
      playerTrigger.current = isMobile ? document.activeElement : trigger;
      const selectPlayer = () => {
        setSelected(p); setPos(p.position); setQ(p.name); setOpen(false); setHi(-1);
      };
      if (isMobile) {
        selectPlayer();
        return;
      }
      flushSync(selectPlayer);
      const profile = profileRef.current;
      scrollToElement(profile);
      profile?.querySelector('article[tabindex], button')?.focus({ preventScroll: true });
    };
    selectionTransition.current?.skipTransition();
    if (selected && !isMobile && document.startViewTransition && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      selectionTransition.current = document.startViewTransition(update);
      selectionTransition.current.ready.catch(() => {});
    } else update();
  };

  useEffect(() => {
    if (!selected || isMobile) return;
    const on = (e) => {
      if (e.key !== "Escape") return;
      if (profileRef.current?.contains(document.activeElement)) dismissDesktopProfile();
      else closePlayer();
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [isMobile, selected]);

  const onKey = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setHi((h) => Math.min(h + 1, matches.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
    else if (e.key === "Enter") {
      e.preventDefault();
      if (hi >= 0 && matches[hi]) pick(matches[hi]);
      else if (matches[0]) pick(matches[0]);
      else if (didYouMean) pick(didYouMean);
    } else if (e.key === "Escape") { setOpen(false); setHi(-1); }
  };

  const showList = open && q.trim().length > 0 && matches.length > 0;
  const cardOpen = !!selected;

  return (
    <section id="search" className="section">
      <div className="wrap">
        <SectionHead
          eyebrow="Player index"
          title="Search"
          intro="Browse the three highest-rated players per position, or search anyone in the index. Every player has a card."
        />

        {error && <div role="alert"><p>We couldn’t load the player ratings.</p><button type="button" className="btn btn-ghost" style={{ marginTop: 12 }} onClick={onRetry}>Try again</button></div>}
        {!loaded && !error && <LoadingPlayers />}
        {loaded && !error && <>
        <div className="search-controls">
          <div className="sub-label mono t10 up" style={{ marginTop: 0, marginBottom: 14 }}>Find a player</div>
          <div className="search-box">
            <div className="search-input angular-sm">
              <IconSearch />
              <input
                ref={inputRef} type="text" value={q} placeholder="Search a player…" autoComplete="off" spellCheck={false}
                role="combobox" aria-label="Search players" aria-expanded={showList} aria-controls={showList ? "player-list" : undefined} aria-autocomplete="list"
                aria-activedescendant={showList && hi >= 0 && matches[hi] ? `opt-${matches[hi].id}` : undefined}
                onChange={(e) => { setQ(e.target.value); setOpen(true); setHi(-1); }}
                onFocus={() => setOpen(true)}
                onBlur={() => { setOpen(false); setHi(-1); }}
                onKeyDown={onKey}
              />
              {q && (
                <button type="button" className="clear" aria-label="Clear search"
                        onClick={() => { setQ(""); inputRef.current?.focus(); }}><IconClose size={14} /></button>
              )}
            </div>

            {showList && (
              <ul id="player-list" role="listbox" className="listbox angular-sm">
                {matches.map((p, i) => (
                  <li key={p.id} id={`opt-${p.id}`} role="option" aria-selected={hi === i}
                      onPointerDown={(e) => e.preventDefault()} onClick={() => pick(p)} onMouseEnter={() => setHi(i)}>
                    <span><Highlight text={p.name} q={q.trim()} /></span>
                    <span className="sm mono">{p.position === 'DM' ? 'MID' : p.position} · {p.team}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="suggest" aria-live="polite">
            {didYouMean && q.trim() && (
              <>Did you mean <button type="button" onClick={(e) => pick(didYouMean, e.currentTarget)}>{didYouMean.name}</button>?</>
            )}
            {!didYouMean && q.trim().length >= 3 && matches.length === 0 && <>No player found for “{q.trim().replaceAll("\u2014", ",")}”.</>}
          </div>

              <div ref={positionToggleRef} className="position-toggle mono" role="group" aria-label="Player directory position">
                {POSITIONS.map((position) => (
                  <button key={position} type="button" aria-pressed={pos === position}
                          onClick={() => switchPosition(position)}>{position}</button>
                ))}
              </div>
        </div>

        <div className="sub-label mono t10 up reveal">Top 3 · {pos === "CB" ? "Centre-backs" : "Midfielders"}</div>
        <div className="top3">
          {top3.map((p, i) => (
            <TopCard key={p.id} p={p} rank={i + 1} onPick={pick} on={selected?.id === p.id} />
          ))}
        </div>

        <div className="search-grid">
          <div>
            <div className="browse">
              <div className="directory-heading">
                <div>
                  <h3 className="mono t11 up">All Players</h3>
                  <p className="mono t10 mute">{pos === "CB" ? "Centre-backs" : "Defensive midfielders"}</p>
                </div>
              </div>
              {directory.map((p, i) => (
                <button key={p.id} type="button" className={`browse-row ${selected?.id === p.id ? "on" : ""}`} onClick={(e) => pick(p, e.currentTarget)}>
                  <span className="n mono t11" aria-label={`Browse position ${pageStart + i + 1}`}>{pageStart + i + 1}</span>
                  <span className="nm">{p.name}{!p.ranked && <span className="directory-status mono">Not ranked</span>}</span>
                  <span className="tm mono">{p.team}</span>
                  <span className="ov mono t11">{displayOverall(p.ovr)}</span>
                </button>
              ))}
              <nav className="directory-pages mono t11" aria-label="Player directory pages">
                <button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</button>
                <span role="status">Page {currentPage} of {pageCount} · {ranked.length} players</span>
                <button type="button" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Next</button>
              </nav>
            </div>

            <p className="directory-note">
              Ranked players first, then unranked; each sorted by overall rating. Numbers show browsing order. Top 3 includes ranked players only. Search covers everyone.
            </p>
          </div>

          {isMobile && <PlayerSheet player={selected} trigger={playerTrigger.current} onClose={closePlayer} />}
          <aside ref={profileRef} className={`card-col ${cardOpen ? "open" : ""}`}>
            {selected && !isMobile ? (
              <PlayerCard player={selected} onClose={dismissDesktopProfile} />
            ) : (
              <div className="empty-card angular">
                <Photo label="Player profile" />
                <div className="display" style={{ fontSize: "1.3rem", color: "var(--text)" }}>Player card</div>
                <p style={{ marginTop: 10, lineHeight: 1.6, fontSize: ".875rem" }}>
                  Search a player or pick one from the list to see their archetype, percentile profile and minutes played.
                </p>
              </div>
            )}
          </aside>
        </div>
        </>}
      </div>
    </section>
  );
}
