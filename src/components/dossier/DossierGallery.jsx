import React from 'react';

export default function DossierGallery({ name, images = [], activeImage, onSelectImage }) {
  return (
    <div className="vp-dossier-gallery">
      <div className="vp-dossier-main-photo">
        <img
          src={images[activeImage] || images[0]}
          alt={`${name} view ${activeImage + 1}`}
        />
      </div>
      {images.length > 1 && (
        <div className="vp-dossier-thumbs" role="group" aria-label="Location photos">
          {images.map((src, idx) => (
            <button
              key={src + idx}
              type="button"
              className={`vp-dossier-thumb${activeImage === idx ? ' is-active' : ''}`}
              onClick={() => onSelectImage(idx)}
              aria-label={`View photo ${idx + 1}`}
              aria-pressed={activeImage === idx}
            >
              <img src={src} alt="" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
