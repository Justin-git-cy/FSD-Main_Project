import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowRight, MapPin } from 'lucide-react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { prefersReducedMotion } from '../../engine';
import Topography from './Topography';

gsap.registerPlugin(ScrollTrigger);

const STORY_PLACES = [
  {
    matchName: 'Savandurga',
    fallbackId: 'savandurga',
    title: 'The granite opens up.',
    place: 'Savandurga Monolith Trek',
    coords: '12° 54′ N / 77° 17′ E · 1226m',
    note: 'A broad rock face, an exposed climb, and a long view over the Arkavathi basin. Go when the stone is dry, and give the midday heat a wide berth.',
    marker: '01 / OPEN COUNTRY',
    image: 'https://images.unsplash.com/photo-1609137144814-7e3e4a9ba140?auto=format&fit=crop&w=800&q=80',
  },
  {
    matchName: 'Turahalli',
    fallbackId: 'turahalli',
    title: 'The canopy closes in.',
    place: 'Turahalli Forest',
    coords: '12° 53′ N / 77° 32′ E · 890m',
    note: 'A pocket of scrub forest and granite boulders at the city’s southern edge. Stay on established paths and leave room for the forest to stay quiet.',
    marker: '02 / UNDER THE CANOPY',
    image: 'https://images.unsplash.com/photo-1513836279014-a89f7a76ae86?auto=format&fit=crop&w=800&q=80',
  },
  {
    matchName: 'Skandagiri',
    fallbackId: 'skandagiri',
    title: 'Old walls meet first light.',
    place: 'Skandagiri Night Trek',
    coords: '13° 25′ N / 77° 40′ E · 1450m',
    note: 'Stone gateways and Tipu-era fort remains above the Chikkaballapur plains. Low cloud can erase familiar landmarks, so keep to the known route.',
    marker: '03 / FORT ABOVE THE CLOUDS',
    image: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=800&q=80',
  },
];

export default function TrailStorySection({ locations }) {
  const storyRef = useRef(null);
  const [activeScene, setActiveScene] = useState(0);

  const resolvedActs = useMemo(() => {
    return STORY_PLACES.map((act) => {
      const match = locations.find((l) =>
        l.name.toLowerCase().includes(act.matchName.toLowerCase())
      );
      return {
        ...act,
        targetUrl: match ? `/location/${match.id}` : `/explore?focus=${act.fallbackId}`,
        image: match?.images?.[0] || act.image,
        rating: match ? (match.rating == null ? 'New' : Number(match.rating).toFixed(1)) : '4.8',
        bestSeason: match?.bestSeason || 'Winter',
      };
    });
  }, [locations]);

  useLayoutEffect(() => {
    const root = storyRef.current;
    const stage = root?.querySelector('.story-stage');
    const deck = root?.querySelector('.story-deck');
    const route = root?.querySelector('.story-route-line');
    const chapters = gsap.utils.toArray(root?.querySelectorAll('.story-chapter') || []);
    if (!root || !stage || !deck || !chapters.length || prefersReducedMotion()) return undefined;

    const context = gsap.context(() => {
      const driver = { value: 0 };
      const timeline = gsap.timeline({
        scrollTrigger: {
          trigger: root,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 0.75,
          invalidateOnRefresh: true,
        },
      });
      timeline.fromTo(
        deck,
        { rotateX: 8, rotateY: -14, yPercent: 4, scale: 0.9 },
        { rotateX: -5, rotateY: 14, yPercent: -4, scale: 1, ease: 'none' },
        0
      );
      if (route) {
        timeline.fromTo(route, { strokeDashoffset: 320 }, { strokeDashoffset: -120, ease: 'none' }, 0);
      }
      timeline.to(
        driver,
        {
          value: STORY_PLACES.length - 0.01,
          ease: 'none',
          onUpdate: () => {
            const idx = Math.min(STORY_PLACES.length - 1, Math.floor(driver.value));
            setActiveScene((prev) => (prev !== idx ? idx : prev));
            stage.dataset.scene = String(idx);
            chapters.forEach((chapter, index) => {
              chapter.classList.toggle('is-active', index === idx);
              if (index === idx) chapter.setAttribute('aria-current', 'step');
              else chapter.removeAttribute('aria-current');
            });
          },
        },
        0
      );
    }, root);

    return () => context.revert();
  }, []);

  return (
    <>
      <header className="story-intro">
        <span className="section-index">02 / THE LAND IN THREE ACTS</span>
        <h2 id="story-title">Step beyond<br />the city line.</h2>
        <p>Scroll through three landscapes around Bangalore. Each one asks you to arrive a little differently.</p>
        <span className="story-scroll-cue"><span /> Keep moving to travel the map</span>
      </header>
      <section id="trail-story" className="trail-story" ref={storyRef} aria-labelledby="story-title">
        <div className="story-chapters">
          {resolvedActs.map((place, index) => (
            <article
              className={`story-chapter${index === 0 ? ' is-active' : ''}`}
              id={`trail-chapter-${index + 1}`}
              aria-current={index === 0 ? 'step' : undefined}
              key={place.fallbackId}
            >
              <div className="story-chapter-meta">
                <span>{place.marker}</span>
                <span>0{index + 1} / 03</span>
              </div>
              <h3>{place.title}</h3>
              <p className="story-place-name">
                <MapPin size={14} aria-hidden="true" /> {place.place} · ★ {place.rating} · {place.bestSeason}
              </p>
              <p className="story-chapter-note">{place.note}</p>
              <Link className="story-chapter-link" to={place.targetUrl}>
                Read the field dossier <ArrowRight size={15} aria-hidden="true" />
              </Link>
              <a
                className="story-next"
                href={`#trail-chapter-${index === resolvedActs.length - 1 ? 1 : index + 2}`}
                aria-label={index === resolvedActs.length - 1 ? 'Return to the first story' : 'Continue to the next landscape'}
              >
                <span>{index === resolvedActs.length - 1 ? 'START AGAIN' : 'NEXT LANDSCAPE'}</span>
                <ArrowDown size={15} aria-hidden="true" />
              </a>
            </article>
          ))}
        </div>
        <div className="story-stage" data-scene={activeScene} aria-hidden="true">
          <div className="story-stage-header">
            <span><span className="story-stage-dot" /> FIELD STUDY / 03</span>
            <span>SCROLL TO TRACE</span>
          </div>
          <div className="story-stage-surface">
            <div className="story-contours"><Topography /></div>
            <div className="story-deck">
              {resolvedActs.map((place, index) => (
                <div className={`story-photo story-photo-${index}`} key={place.fallbackId}>
                  <img
                    src={place.image}
                    alt=""
                    loading={index === 0 ? 'eager' : 'lazy'}
                    decoding="async"
                    width="480"
                    height="380"
                  />
                  <span className="story-photo-index">0{index + 1}</span>
                </div>
              ))}
              <div className="story-route-pin story-route-pin-start"><MapPin size={17} /></div>
              <div className="story-route-pin story-route-pin-end"><MapPin size={17} /></div>
            </div>
            <svg className="story-route-overlay" viewBox="0 0 700 620" aria-hidden="true">
              <path className="story-route-line" d="M90 505 C140 415 250 465 300 365 S420 315 440 242 S510 138 618 91" />
            </svg>
            <div className="story-coordinate story-coordinate-top">{resolvedActs[activeScene]?.coords}</div>
            <div className="story-coordinate story-coordinate-bottom">FIELD NOTES<br /><b>BENGALURU EDGE</b></div>
          </div>
          <div className="story-stage-footer">
            <span>CONTOUR / <b><span className="story-current-number">0{activeScene + 1}</span> / 03</b></span>
            <span className="story-footer-bars"><i /><i /><i /></span>
          </div>
        </div>
      </section>
    </>
  );
}
