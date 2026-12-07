"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Homepage hero media — GTI's own hero videos, in order, looping forever.
 *
 * 01-welding.mp4 -> 02-inspection.mp4 -> 03-testing.mp4 -> back to 01.
 * Muted, autoplay, no controls, no sound. Restarts from the first video
 * on every visit. No hero photo in this section — the videos play over a
 * solid navy base, so the white hero text stays readable even if a video
 * cannot play.
 */
const HERO_VIDEOS = [
  "/videos/hero/01-welding.mp4",
  "/videos/hero/02-inspection.mp4",
  "/videos/hero/03-testing.mp4",
] as const;

export function HeroBackground() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [index, setIndex] = useState(0);
  const [videoFailed, setVideoFailed] = useState(false);
  const failedRef = useRef(new Set<number>());

  // (Re)start playback whenever the active video changes.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || videoFailed) return;
    video.load();
    const play = video.play();
    if (play) play.catch(() => undefined);
  }, [index, videoFailed]);

  const playNext = useCallback(() => {
    setIndex((current) => (current + 1) % HERO_VIDEOS.length);
  }, []);

  const handleError = useCallback(() => {
    failedRef.current.add(index);
    if (failedRef.current.size >= HERO_VIDEOS.length) {
      // Every video failed — leave the navy base showing.
      setVideoFailed(true);
      return;
    }
    playNext();
  }, [index, playNext]);

  return (
    <>
      {/* Solid navy base — no hero photo in this section; the videos play over it */}
      <div className="absolute inset-0 bg-navy-deep" />

      {!videoFailed ? (
        <video
          ref={videoRef}
          key={HERO_VIDEOS[index]}
          className="absolute inset-0 h-full w-full object-cover"
          autoPlay
          muted
          playsInline
          preload="auto"
          aria-hidden="true"
          onEnded={playNext}
          onError={handleError}
        >
          <source src={HERO_VIDEOS[index]} type="video/mp4" />
        </video>
      ) : null}

      {/* Dark enough for white hero text on every video — strongest on the
          left where the headline sits, plus a bottom shade for mobile,
          where the hero copy sits at the bottom of the section. The
          videos stay colourful on the right. */}
      <div className="absolute inset-0 bg-gradient-to-r from-navy-deep/85 via-navy/62 to-navy/30" />
      <div className="absolute inset-0 bg-gradient-to-t from-navy-deep/65 via-navy-deep/15 to-transparent" />
    </>
  );
}
