import { Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowRight, MessageCircle, Package, ShoppingCart } from 'lucide-react'
import { StorefrontHeader } from './StorefrontHeader'
import { countCartUnits, readCart } from './cart'
import { whatsappUrl } from './whatsapp'
import chop from './chop-boca.jpg'
import { StorefrontFooter } from './StorefrontFooter'
import './storefront.css'
import './home.css'

const steps = [
  { title: 'Armá tu carrito', detail: 'Elegí los productos, sus variantes y las cantidades.', Icon: ShoppingCart },
  { title: 'Enviá tu solicitud', detail: 'Cargá tus datos. Guardamos el pedido y dejamos listo el mensaje para WhatsApp.', Icon: MessageCircle },
  { title: 'Coordiná con nosotros', detail: 'Por WhatsApp confirmamos disponibilidad, forma de pago y entrega.', Icon: Package },
]

export function StorefrontHome() {
  const [cartCount] = useState(() => countCartUnits(readCart()))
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
    <div className="storefront storefront-home">
      <div className="dark" id="inicio">
        <StorefrontHeader isHome cartCount={cartCount} />
        <section className="hero shell" ref={heroRef} aria-labelledby="hero-title">
        <div className="bubble warm" aria-hidden="true"></div><div className="bubble violet" aria-hidden="true"></div>
        <div><h1 id="hero-title"><span>Materializá tus</span><span className="display">ideas en 3D</span></h1><p>Chops, llaveros y diseños propios impresos en 3D.</p><div className="actions"><Link className="button primary" to="/catalogo">Ver catálogo</Link><a className="secondary" href="#personalizados">Pedidos por cantidad</a></div></div>
        </section>
      </div>
      <main>
        <section id="como-pedir" className="order-section" aria-labelledby="como-pedir-titulo">
          <div className="shell">
            <div className="order-intro">
              <h2 id="como-pedir-titulo">Hacé tu pedido</h2>
              <Link className="button primary home-action" to="/catalogo">
                Ir al catálogo <ArrowRight aria-hidden="true" size={19} />
              </Link>
            </div>
            <ol className="order-steps" role="list">
              {steps.map(({ title, detail, Icon }, index) => (
                <li key={title}>
                  <div className="order-step-mark">
                    <span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                    <Icon aria-hidden="true" size={26} strokeWidth={1.55} />
                  </div>
                  <h3>{title}</h3>
                  <p>{detail}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="nosotros" className="workshop-section" aria-labelledby="nosotros-titulo">
          <div className="shell workshop-layout">
            <div className="workshop-copy">
              <h2 id="nosotros-titulo">Diseño e impresión 3D</h2>
              <p>Hacemos chops con interior de aluminio, llaveros y piezas de diseño propio. La impresión 3D nos permite trabajar el relieve, combinar colores y personalizar piezas para regalos, eventos o tu marca.</p>
              <a className="home-text-link" href="#personalizados">
                Consultá por piezas personalizadas <ArrowDown aria-hidden="true" size={18} />
              </a>
            </div>
            <figure className="workshop-photo">
              <div className="workshop-frame">
                <img src={chop} alt="Chop azul y amarillo sostenido en mano, con el escudo y los detalles en relieve" width={712} height={950} loading="lazy" />
              </div>
            </figure>
          </div>
        </section>

        <section id="contacto" className="custom-section" aria-labelledby="personalizados">
          <div className="shell custom-layout">
            <div className="custom-copy">
              <h2 id="personalizados">Trabajos a medida</h2>
              <p>¿Necesitás llaveros para un evento o piezas con tu marca? Contanos qué querés hacer y vemos cómo producirlo.</p>
              {whatsappUrl ? (
                <a className="button primary home-action" href={whatsappUrl + '?text=' + encodeURIComponent('¡Hola! Quiero consultar por un trabajo a medida.')}>
                  Consultar por WhatsApp <ArrowRight aria-hidden="true" size={19} />
                </a>
              ) : (
                <p role="status">WhatsApp no está disponible en este momento.</p>
              )}
            </div>
            <div className="custom-brief">
              <h3>Qué contarnos en el mensaje</h3>
              <ul>
                <li>Qué pieza querés y para qué la necesitás.</li>
                <li>Cuántas unidades y para cuándo.</li>
                <li>Si tenés un logo, boceto o foto, adjuntalo.</li>
              </ul>
            </div>
          </div>
        </section>
      </main>

      <StorefrontFooter />
    </div>
  )
}
