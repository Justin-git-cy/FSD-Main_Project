import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, Link2, Loader2, X } from 'lucide-react';
import { apiRequest } from '../utils/api';
import './PhotoUploader.css';

const MAX_FILE_BYTES = 8 * 1024 * 1024;

export default function PhotoUploader({
  value = [],
  onChange,
  maxFiles = 5,
  scope = 'trail',
  label = 'Trail Photos',
}) {
  const inputRef = useRef(null);
  const [uploadEnabled, setUploadEnabled] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [urlInput, setUrlInput] = useState('');

  const urls = Array.isArray(value) ? value.filter(Boolean) : value ? [value] : [];

  useEffect(() => {
    let active = true;
    apiRequest('/uploads/config')
      .then((res) => {
        if (active) setUploadEnabled(Boolean(res?.data?.enabled));
      })
      .catch(() => {
        if (active) setUploadEnabled(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const emitChange = (nextUrls) => {
    if (maxFiles === 1) {
      onChange(nextUrls[0] || '');
    } else {
      onChange(nextUrls.slice(0, maxFiles));
    }
  };

  const uploadFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    if (!uploadEnabled) {
      setError('Server direct uploads are not configured; paste an https:// photo URL below.');
      return;
    }

    const remaining = maxFiles === 1 ? 1 : Math.max(0, maxFiles - urls.length);
    if (remaining === 0) {
      setError(`Maximum of ${maxFiles} photos reached.`);
      return;
    }

    setError('');
    setUploading(true);
    const uploaded = [];

    try {
      for (const file of files.slice(0, remaining)) {
        if (!file.type.startsWith('image/')) {
          throw new Error(`${file.name} is not an image file.`);
        }
        if (file.size > MAX_FILE_BYTES) {
          throw new Error(`${file.name} exceeds the 8 MB limit.`);
        }

        const sigRes = await apiRequest('/uploads/signature', {
          method: 'POST',
          body: { scope },
        });
        const sig = sigRes.data;

        const form = new FormData();
        form.append('file', file);
        form.append('api_key', sig.apiKey);
        form.append('timestamp', String(sig.timestamp));
        form.append('signature', sig.signature);
        form.append('folder', sig.folder);
        form.append('transformation', sig.transformation);

        const cloudRes = await fetch(
          `https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`,
          { method: 'POST', body: form }
        );
        const cloudJson = await cloudRes.json();
        if (!cloudRes.ok || !cloudJson.secure_url) {
          throw new Error(cloudJson?.error?.message || 'Cloudinary upload failed');
        }
        uploaded.push(cloudJson.secure_url);
      }

      if (maxFiles === 1) {
        emitChange([uploaded[0]]);
      } else {
        emitChange([...urls, ...uploaded]);
      }
    } catch (err) {
      setError(err.message || 'Unable to upload photo.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleAddUrl = () => {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:') {
        setError('Image URL must start with https://');
        return;
      }
    } catch {
      setError('Please enter a valid https:// URL.');
      return;
    }
    setError('');
    if (maxFiles === 1) {
      emitChange([trimmed]);
    } else if (!urls.includes(trimmed)) {
      emitChange([...urls, trimmed]);
    }
    setUrlInput('');
  };

  const handleRemove = (idx) => {
    emitChange(urls.filter((_, i) => i !== idx));
  };

  return (
    <div className="vp-uploader">
      <span className="vp-label">{label} ({urls.length}/{maxFiles})</span>

      {uploadEnabled && (
        <div
          className={`vp-uploader-drop${dragging ? ' is-dragging' : ''}`}
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            uploadFiles(e.dataTransfer.files);
          }}
        >
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            multiple={maxFiles > 1}
            hidden
            onChange={(e) => uploadFiles(e.target.files)}
          />
          <span className="vp-uploader-drop-head">
            {uploading ? <Loader2 size={15} /> : <ImagePlus size={15} aria-hidden="true" />}
            <span>{uploading ? 'Optimizing & uploading to Cloudinary...' : 'Drop photos or click to upload'}</span>
          </span>
          <p className="vp-uploader-note">
            Direct signed upload · auto WebP optimization · up to 8 MB per photo
          </p>
        </div>
      )}

      <div className="vp-uploader-url-row">
        <input
          type="url"
          className="vp-input"
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          placeholder="https://images.unsplash.com/..."
          aria-label={`${label} URL`}
        />
        <button type="button" className="vp-btn-secondary" onClick={handleAddUrl}>
          <Link2 size={14} aria-hidden="true" />
          <span>{maxFiles === 1 ? 'Set URL' : 'Add URL'}</span>
        </button>
      </div>

      {!uploadEnabled && (
        <p className="vp-uploader-note">
          Direct file upload activates automatically when Cloudinary keys are configured in <code>backend/.env</code>. Using HTTPS URL mode.
        </p>
      )}

      {error && <span className="vp-error-text">{error}</span>}

      {urls.length > 0 && (
        <div className="vp-uploader-thumbs">
          {urls.map((src, idx) => (
            <div className="vp-uploader-thumb" key={`${src}-${idx}`}>
              <img src={src} alt={`Selected upload ${idx + 1}`} />
              <button
                type="button"
                className="vp-uploader-remove"
                onClick={() => handleRemove(idx)}
                aria-label={`Remove photo ${idx + 1}`}
              >
                <X size={12} aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
