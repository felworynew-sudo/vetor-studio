import { useEffect, useRef } from 'react';
import { withBase } from '../../utils/format';

export default function LightStudio({ language }) {
  const ref = useRef(null);
  useEffect(() => {
    const frame = ref.current;
    let visible = true;
    const notify = () => frame.contentWindow?.postMessage({ type: 'wmy-light-visibility', visible: visible && !document.hidden }, '*');
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; notify(); });
    observer.observe(frame);
    frame.addEventListener('load', notify);
    document.addEventListener('visibilitychange', notify);
    return () => {
      observer.disconnect();
      frame.removeEventListener('load', notify);
      document.removeEventListener('visibilitychange', notify);
    };
  }, []);
  return <div className="vt-light">
    <iframe ref={ref} title={language === 'en' ? 'Light studio' : 'Студия света'} sandbox="allow-scripts allow-downloads" allowFullScreen
      style={{ display:'block', border:0, width:'100%', height:'clamp(620px,82dvh,1000px)', borderRadius:16 }}
      src={withBase('/tools/light-studio.html')} />
  </div>;
}
