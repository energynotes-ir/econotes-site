"use client";

import { useEffect, useSyncExternalStore } from "react";
import Dashboard from "./dashboard";
import { startLandingScene } from "./landing-scene";
import "./landing.css";

function subscribe(callback: () => void) {
  window.addEventListener("hashchange", callback);
  window.addEventListener("popstate", callback);
  return () => {
    window.removeEventListener("hashchange", callback);
    window.removeEventListener("popstate", callback);
  };
}

function Landing() {
  useEffect(() => startLandingScene(), []);

  return <main className="landing-experience">
    <div className="landing-journey" id="journey">
      <div className="landing-stage">
        <canvas className="landing-scene" id="scene" aria-hidden="true" />
        <div className="landing-grain" aria-hidden="true" />
        <header className="landing-topbar">
          <a className="landing-brand" href="#" aria-label="اکونوتس، آغاز صفحه"><span className="landing-brand-mark" aria-hidden="true"><i /><i /><i /></span><span>اکونوتس</span></a>
          <span className="landing-topnote">اقتصاد، با نگاهی دیگر</span>
          <a className="landing-toplink" href="#/overview">ورود به داشبورد <span aria-hidden="true">↖</span></a>
        </header>
        <div className="landing-intro">
          <p className="landing-intro-label">به گفتهٔ هال واریان، توانایی درک داده‌ها و استخراج ارزش از آن‌ها مهارتی مهم است.</p>
          <h1>اقتصاد را<br /><span>جور دیگری ببین.</span></h1>
          <p className="landing-intro-copy">از میان هزاران نقطه، تصویری روشن‌تر بساز.</p>
          <a className="landing-enter" href="#/overview"><span>کاوش در اکونوتس</span><span className="landing-enter-arrow" aria-hidden="true">↖</span></a>
        </div>
        <div className="landing-formed" aria-hidden="true"><p>نقطه‌ها کنار هم معنا پیدا می‌کنند.</p></div>
        <div className="landing-side-note" aria-hidden="true"><span>داده</span><span className="landing-side-line" /><span>نگاه</span></div>
        <div className="landing-bottom-bar">
          <span className="landing-bottom-caption">اکونوتس · اقتصاد کلان و بازارهای ایران</span>
          <button className="landing-scroll-cue" type="button" aria-label="ادامهٔ تجربه"><span className="landing-scroll-icon" aria-hidden="true"><i /></span><span className="landing-cue-text">آرام اسکرول کنید</span><span className="landing-cue-arrow" aria-hidden="true">↓</span></button>
          <span className="landing-progress" aria-hidden="true"><span>۰</span><span className="landing-progress-line"><i /></span><span>۱</span></span>
        </div>
      </div>
    </div>
  </main>;
}

export default function HomeExperience() {
  const dashboard = useSyncExternalStore(subscribe, () => Boolean(window.location.hash && window.location.hash !== "#"), () => false);
  useEffect(() => { if (dashboard) window.scrollTo(0, 0); }, [dashboard]);
  return dashboard ? <Dashboard /> : <Landing />;
}
