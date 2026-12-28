import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

/**
 * Smooth scrolling plus scroll-triggered reveals for any `[data-reveal]` element.
 * Skipped entirely when the visitor prefers reduced motion.
 */
export function initMotion(): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  gsap.registerPlugin(ScrollTrigger);

  const lenis = new Lenis();
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);

  // Safety net: ScrollTrigger can miss scrolls it did not see through Lenis (WebKit with
  // scrollIntoView, find-in-page, focus moving to a lower element). The browser's own
  // IntersectionObserver plays any reveal that reaches the screen, so content never
  // stays invisible.
  const tweens = new WeakMap<Element, ReturnType<typeof gsap.to>>();
  const observer =
    'IntersectionObserver' in window
      ? new IntersectionObserver(
          (entries, self) => {
            for (const entry of entries) {
              if (!entry.isIntersecting) continue;
              self.unobserve(entry.target);
              tweens.get(entry.target)?.play();
            }
          },
          { rootMargin: '0px 0px -15% 0px' },
        )
      : null;

  for (const el of gsap.utils.toArray<HTMLElement>('[data-reveal]')) {
    const tween = gsap.to(el, {
      opacity: 1,
      y: 0,
      duration: 0.9,
      ease: 'power3.out',
      scrollTrigger: { trigger: el, start: 'top 85%' },
    });
    tweens.set(el, tween);
    observer?.observe(el);
  }

  // A reveal whose start the visitor can never scroll to (the last lines of a page, or a page
  // shorter than the window) would otherwise stay invisible. Play those straight away, and
  // check again whenever ScrollTrigger re-measures the page, for example after photos load.
  const revealUnreachable = () => {
    const maxScroll = ScrollTrigger.maxScroll(window);
    for (const trigger of ScrollTrigger.getAll()) {
      if (trigger.start > maxScroll) trigger.animation?.play();
    }
  };
  ScrollTrigger.addEventListener('refresh', revealUnreachable);
  revealUnreachable();
}
