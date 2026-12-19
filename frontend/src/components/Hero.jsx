import {
  ArrowRight,
  Workflow,
  Menu,
  Rocket,
  CloudLightning,
  FlaskConical,
} from "lucide-react";
import { motion } from "framer-motion";
import { useState, useEffect } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Cloud from "../illustrations/Cloud";
import { aws } from "../services/api";
export default function Hero({ connected, init }) {
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    if (
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      navigator.hardwareConcurrency < 4
    ) {
      document.querySelector(".scene").pauseAnimations();
      return;
    }
    gsap.utils.toArray("main section").forEach((el) =>
      gsap.from(el.querySelectorAll(".heading,.panel"), {
        scrollTrigger: { trigger: el, start: "top 96%" },
        y: 16,
        opacity: 0,
        stagger: 0.08,
        duration: 0.45,
      }),
    );
    gsap.to(".scene", {
      y: 32,
      scrollTrigger: {
        trigger: "#home",
        scrub: true,
        start: "top top",
        end: "bottom top",
      },
    });
  }, []);
  return (
    <>
      <header>
        <div className="wrap bar">
          <a className="logo" href="#home">
            <svg width="39" height="40" viewBox="0 0 40 40">
              <path fill="#2878d4" d="M5 2h15l14 29h6v7H29L15 9H5Z" />
              <path fill="#ff7849" d="M0 38l12-25 5 10-7 15Z" />
            </svg>
            Lambda<span>Verse</span>
          </a>
          <nav className={menu ? "open" : ""}>
            {Object.entries({
              home: "Home",
              functions: "Functions",
              events: "Event Triggers",
              architecture: "Architecture",
              monitoring: "Monitoring",
            }).map(([id, label]) => (
              <a key={id} href={"#" + id} onClick={() => setMenu(false)}>
                {label}
              </a>
            ))}
          </nav>
          <button
            className="status"
            onClick={init}
            title={
              connected ? "Connected · Refresh" : "Disconnected · Reconnect"
            }
          >
            <b className={connected ? "online" : ""} />
            {aws ? "AWS" : "Demo"} Mode
          </button>
          <a className="primary start" href={aws ? "#functions" : "#lab"}>
            Get Started <ArrowRight />
          </a>
          <button
            className="mobile"
            aria-label="Menu"
            onClick={() => setMenu(!menu)}
          >
            <Menu />
          </button>
        </div>
      </header>
      {aws && (
        <form
          className="wrap flex gap-3 py-3"
          onSubmit={(e) => {
            e.preventDefault();
            sessionStorage.token = e.target.elements.jwt.value;
            e.target.reset();
            init();
          }}
        >
          <input name="jwt" type="password" placeholder="Authorized JWT" />
          <button className="primary">Connect AWS</button>
        </form>
      )}
      <div id="home">
        <div className="wrap hero">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="intro"
          >
            <div className="eyebrow">
              <CloudLightning /> AWS Lambda Playground
            </div>
            <h1>
              Build. Deploy.
              <br />
              <span>
                Trigger Magic.
                <svg viewBox="0 0 200 16">
                  <path d="M3 13Q86 -3 197 9Q98 7 3 16" fill="#ff7849" />
                </svg>
              </span>
            </h1>
            <p>Experience the power of event-driven serverless computing.</p>
            <div className="actions">
              <a className="primary cta" href="#functions">
                <Rocket />
                Launch Workspace
              </a>
              <a className="secondary cta" href="#architecture">
                <Workflow />
                Explore Architecture
              </a>
            </div>
            {!aws && (
              <a className="lab-link" href="#lab">
                <FlaskConical />
                Try the guided reliability lab <ArrowRight />
              </a>
            )}
          </motion.div>
          <div className="art">
            <Cloud />
          </div>
        </div>
      </div>
    </>
  );
}
