import React from 'react';

export default function Topography({ routeRef }) {
  return (
    <svg className="topography" viewBox="0 0 700 700" aria-hidden="true" focusable="false">
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((ring) => (
        <ellipse
          key={ring}
          cx="375"
          cy="347"
          rx={92 + ring * 29}
          ry={65 + ring * 25}
          transform="rotate(-31 375 347)"
          className={`topography-line topo-${ring}`}
        />
      ))}
      <path
        ref={routeRef}
        className="route-trace"
        d="M72 568 C166 501 159 438 254 432 S335 355 390 366 S466 295 450 230 S521 176 607 95"
      />
      <circle cx="72" cy="568" r="6" className="route-point route-start" />
      <circle cx="607" cy="95" r="8" className="route-point route-end" />
      <circle cx="254" cy="432" r="4" className="route-stop" />
      <circle cx="450" cy="230" r="4" className="route-stop" />
    </svg>
  );
}
