import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { gsap } from 'gsap';
import { ease, isTouch, onScroll, prefersReducedMotion } from '../../engine';

export default function FieldArchiveLedger({ archiveRows, totalCount }) {
  const indexListRef = useRef(null);
  const previewBoxRef = useRef(null);
  const previewImgRef = useRef(null);

  useEffect(() => {
    const list = indexListRef.current;
    const box = previewBoxRef.current;
    const img = previewImgRef.current;
    if (!list || !box || !img || isTouch() || prefersReducedMotion()) return undefined;

    const xTo = gsap.quickTo(box, 'x', { duration: 0.55, ease: 'power3.out' });
    const yTo = gsap.quickTo(box, 'y', { duration: 0.55, ease: 'power3.out' });
    const rotTo = gsap.quickTo(box, 'rotate', { duration: 0.75, ease: 'power3.out' });
    let lastX = 0;
    let px = 0;
    let py = 0;

    const move = (e) => {
      px = e.clientX;
      py = e.clientY;
      xTo(px);
      yTo(py);
      rotTo(gsap.utils.clamp(-10, 10, (px - lastX) * 0.55));
      lastX = px;
    };

    const show = (e) => {
      const src = e.currentTarget.getAttribute('data-preview');
      if (!src) return;
      img.src = src;
      gsap.to(box, { autoAlpha: 1, scale: 1, duration: 0.4, ease: ease.out, overwrite: 'auto' });
    };

    const hide = () => {
      gsap.to(box, { autoAlpha: 0, scale: 0.88, duration: 0.35, ease: ease.out, overwrite: 'auto' });
    };

    const links = list.querySelectorAll('a[data-preview]');
    links.forEach((a) => {
      a.addEventListener('pointerenter', show);
      a.addEventListener('focus', show);
    });
    list.addEventListener('pointerleave', hide);
    window.addEventListener('pointermove', move, { passive: true });
    const offScroll = onScroll(() => {
      const hovered = document.elementFromPoint(px, py);
      if (!hovered || !list.contains(hovered)) hide();
    });

    return () => {
      links.forEach((a) => {
        a.removeEventListener('pointerenter', show);
        a.removeEventListener('focus', show);
      });
      list.removeEventListener('pointerleave', hide);
      window.removeEventListener('pointermove', move);
      offScroll();
    };
  }, [archiveRows]);

  if (!archiveRows.length) return null;

  return (
    <div className="home-archive" aria-label="Additional verified places ledger">
      <div className="home-archive-head">
        <span>FIELD LEDGER / MORE VERIFIED ROUTES</span>
        <span>{totalCount} TOTAL IN ATLAS</span>
      </div>
      <ul className="home-archive-list" ref={indexListRef}>
        {archiveRows.map((item, idx) => (
          <li key={item.id}>
            <Link
              to={`/location/${item.id}`}
              data-preview={item.images?.[0]}
              className="home-archive-row"
            >
              <span className="archive-num">0{idx + 6}</span>
              <img
                src={item.images?.[0]}
                alt=""
                className="archive-thumb-mobile"
                loading="lazy"
                width="48"
                height="36"
              />
              <strong className="archive-name">{item.name}</strong>
              <span className="archive-cat">{item.categoryName}</span>
              <span className="archive-season">{item.bestSeason}</span>
              <span className="archive-rating">★ {item.rating == null ? 'New' : Number(item.rating).toFixed(1)}</span>
              <ArrowUpRight size={15} className="archive-arrow" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
      <div className="home-index-preview" ref={previewBoxRef} aria-hidden="true">
        <img ref={previewImgRef} alt="" />
      </div>
    </div>
  );
}
