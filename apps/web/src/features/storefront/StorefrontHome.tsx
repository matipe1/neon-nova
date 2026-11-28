import { Link } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import { StorefrontHeader } from './StorefrontHeader'
import { whatsappUrl } from './whatsapp'
import './storefront.css'

export function StorefrontHome() {
  const heroRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const backdrop = heroRef.current
    if (!backdrop) return
    const motionPreference = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
    const moveBubbles = (x: number, y: number) => {
      for (const [name, distance] of [['warm', 108], ['violet', -156]] as const) {
        backdrop.style.setProperty('--' + name + '-x', x * distance + 'px');
        backdrop.style.setProperty('--' + name + '-y', y * distance + 'px');
      }
    }
    const onPointerMove = (event: PointerEvent) => {
      if (!motionPreference.matches) return
      const bounds = backdrop.getBoundingClientRect()
      moveBubbles((event.clientX - bounds.left) / bounds.width - .5, (event.clientY - bounds.top) / bounds.height - .5)
    }
    const reset = () => moveBubbles(0, 0)
    backdrop.addEventListener('pointermove', onPointerMove)
    backdrop.addEventListener('pointerleave', reset)
    motionPreference.addEventListener('change', reset)
    return () => {
      backdrop.removeEventListener('pointermove', onPointerMove)
      backdrop.removeEventListener('pointerleave', reset)
      motionPreference.removeEventListener('change', reset)
    }
  }, [])

  return (
    <div className="storefront">
      <div className="dark" id="inicio">
        <StorefrontHeader isHome />
        <section className="hero shell" ref={heroRef} aria-labelledby="hero-title">
        <div className="bubble warm" aria-hidden="true"></div><div className="bubble violet" aria-hidden="true"></div>
        <div><h1 id="hero-title"><span>Materializá tus</span><span className="display">ideas en 3D</span></h1><p>Chops, llaveros y diseños propios impresos en 3D.</p><div className="actions"><Link className="button primary" to="/catalogo">Ver catálogo</Link><a className="secondary" href="#personalizados">Pedidos por cantidad</a></div></div>
        </section>
      </div>
      <main>
      <section id="como-pedir" className="shell steps-section"><h2>Hacé tu pedido</h2>
      <ol className="steps" role="list">
      <li className="step"><span className="step-number" aria-hidden="true">01</span><span className="step-icon"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M2 3h3l3 12h10l3-8H6m5 4h6m-3-3v6"/><circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/></svg></span><h3>Agregá al carrito</h3><p>Elegí producto, variante y cantidad.</p><Link className="button primary" to="/catalogo">Armar pedido</Link></li>
      <li className="step"><span className="step-number" aria-hidden="true">02</span><span className="step-icon"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M20 11.5a8 8 0 0 1-8 8 8.6 8.6 0 0 1-3.7-.8L4 20l1.2-4a8 8 0 1 1 14.8-4.5Z"/><path d="M9 11.5h6m-6 3h3"/></svg></span><h3>Envialo por WhatsApp</h3><p>Tu pedido queda guardado y el mensaje, listo.</p></li>
      <li className="step"><span className="step-number" aria-hidden="true">03</span><span className="step-icon"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="m4 7 8-4 8 4v10l-8 4-8-4V7Zm0 0 8 4 8-4m-8 4v10m-4-16 8 4"/></svg></span><h3>Coordinamos la entrega</h3><p>Confirmamos tu pedido, el pago y la entrega.</p></li>
      </ol></section>
      <section id="nosotros" className="shell home-info brand-story" aria-labelledby="nosotros-titulo">
        <h2 id="nosotros-titulo"><span>Diseño e</span><span>impresión 3D</span></h2>
        <div className="story-content">
          <p>En NeonNova hacemos objetos para regalar, usar y personalizar. En el catálogo encontrás chops, llaveros y diseños propios.</p>
          <div className="story-links">
            <Link to="/catalogo">Explorá el catálogo <span aria-hidden="true">→</span></Link>
            <a href="#personalizados">Consultá por piezas personalizadas <span aria-hidden="true">→</span></a>
          </div>
        </div>
      </section>
      <section id="contacto" className="shell home-info brand-story contact-section" aria-labelledby="contacto-titulo">
        <h2 id="contacto-titulo">Contacto</h2>
        <div id="personalizados" className="story-content">
          <p>¿Necesitás piezas personalizadas por cantidad? Contanos qué querés hacer y cuántas unidades necesitás.</p>
          {whatsappUrl ? (
            <a className="button primary" href={whatsappUrl}>Escribinos por WhatsApp</a>
          ) : (
            <button className="primary" type="button" disabled>WhatsApp no disponible</button>
          )}
        </div>
      </section>
      </main>
      <footer className="shell footer home-footer">
        <span>© NeonNova 3D</span>
        <a href="#inicio">Volver arriba <span aria-hidden="true">↑</span></a>
      </footer>
    </div>
  )
}
