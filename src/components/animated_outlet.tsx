import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useLocation, useOutlet } from "react-router-dom";

// While a page fades out it stays mounted ~150ms after the URL has changed.
// Its frozen route context (useParams, nested outlets) keeps old values, but
// live contexts (useLocation, useSearchParams, useNavigate identity) already
// reflect the new URL — page effects keyed on those must guard against firing
// mid-exit (see author_login.tsx).
function pageKey(pathname: string): string {
  // /map renders its prefecture sub-routes as an in-page overlay; keep one key
  // for the whole subtree so switching sub-routes doesn't remount the map.
  if (pathname === '/map' || pathname.startsWith('/map/')) return '/map';
  // photo→photo (lucky dice) and city changes within a prefecture update in
  // place like they did pre-fade, instead of remounting through a blank frame.
  if (pathname.startsWith('/photo/')) return '/photo';
  const prefecture = pathname.match(/^\/prefecture\/[^/]+/);
  if (prefecture) return prefecture[0];
  return pathname;
}

export default function AnimatedOutlet() {
  // useOutlet resolves the route element eagerly, so AnimatePresence keeps a
  // snapshot of the old page while it fades out (a bare <Outlet/> would
  // re-render to the new page mid-exit).
  const outlet = useOutlet();
  const { pathname } = useLocation();
  const reduceMotion = useReducedMotion();

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={pageKey(pathname)}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: { duration: reduceMotion ? 0 : 0.2, ease: 'easeOut' } }}
        exit={{ opacity: 0, pointerEvents: 'none', transition: { duration: reduceMotion ? 0 : 0.15, ease: 'easeIn' } }}
      >
        {outlet}
      </motion.div>
    </AnimatePresence>
  );
}
