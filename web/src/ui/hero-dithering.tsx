'use client';

import { ArrowRight, Terminal } from 'lucide-react';

// Adapted from Cult UI's HeroDithering. License: /landing/CULT-LICENSE.txt.
import { createContext, type ReactNode, useContext } from 'react';
import { Link } from 'react-router';

type HeroProps = {
  title: ReactNode;
  subtitle: ReactNode;
  description: string;
  children: ReactNode;
};
const HeroContext = createContext<Omit<HeroProps, 'children'> | null>(null);
function useHero() {
  const value = useContext(HeroContext);
  if (!value) throw new Error('Hero components require HeroDitheringRoot');
  return value;
}
export function HeroDitheringRoot({ children, ...props }: HeroProps) {
  return (
    <HeroContext.Provider value={props}>
      <section className="landing-hero" data-slot="hero-dithering-root">
        {children}
      </section>
    </HeroContext.Provider>
  );
}
export function HeroDitheringContainer({ children }: { children: ReactNode }) {
  return (
    <div className="hero-layout" data-slot="hero-dithering-container">
      {children}
    </div>
  );
}
export function HeroDitheringContent({ children }: { children: ReactNode }) {
  return (
    <div className="hero-content" data-slot="hero-dithering-content">
      {children}
    </div>
  );
}
export function HeroDitheringHeading() {
  const { title, subtitle } = useHero();
  return (
    <h1 data-slot="hero-dithering-heading">
      {title}
      <br />
      {subtitle}
    </h1>
  );
}
export function HeroDitheringDescription() {
  return (
    <p className="hero-description" data-slot="hero-dithering-description">
      {useHero().description}
    </p>
  );
}
export function HeroDitheringActions() {
  return (
    <div className="landing-actions" data-slot="hero-dithering-actions">
      <Link className="landing-button primary" to="/lab">
        <span>Open laboratory</span>
        <ArrowRight size={17} aria-hidden="true" />
      </Link>
      <Link className="landing-button secondary" to="/local">
        <Terminal size={16} aria-hidden="true" />
        <span>Run locally</span>
      </Link>
    </div>
  );
}
export function HeroDitheringBadges() {
  return (
    <div className="hero-badges" data-slot="hero-dithering-badges">
      <span>Go runtime</span>
      <span>Local execution</span>
      <span>Open source</span>
    </div>
  );
}
export function HeroDitheringVisual({ children }: { children: ReactNode }) {
  return (
    <div className="hero-visual" data-slot="hero-dithering-visual">
      {children}
    </div>
  );
}
