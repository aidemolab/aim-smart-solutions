"use client";

import { useEffect } from "react";

// Draws the journey road as the map scrolls into view. Without JavaScript, with reduced motion,
// or when the map is already on screen at load, the road is simply shown as it is.
export default function JourneyMapMotion() {
  useEffect(() => {
    const map = document.querySelector<HTMLElement>("[data-jmap]");
    if (!map || !("IntersectionObserver" in window)) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (map.getBoundingClientRect().top < window.innerHeight * 0.85) return;
    map.classList.add("is-armed");
    let done = false;
    const draw = () => {
      if (done || map.getBoundingClientRect().top > window.innerHeight * 0.75) return;
      done = true;
      map.classList.add("is-drawn");
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
    };
    // The observer is the main trigger; the scroll check is a safety net, so the road can never
    // stay hidden. (A ratio threshold would never fire on a phone, where the map is very tall.)
    const observer = new IntersectionObserver(() => draw(), { threshold: [0, 0.01], rootMargin: "0px 0px -25% 0px" });
    const onScroll = () => draw();
    observer.observe(map);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { observer.disconnect(); window.removeEventListener("scroll", onScroll); };
  }, []);
  return null;
}
