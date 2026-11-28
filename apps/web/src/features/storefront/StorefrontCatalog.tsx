import { Link } from '@tanstack/react-router'
import chop from './chop-boca.jpg'
import { StorefrontHeader } from './StorefrontHeader'
import { whatsappUrl } from './whatsapp'
import { demoMode } from '@/lib/demoMode'
import { DemoCatalogRequest } from './DemoCatalogRequest'
import './storefront.css'

const productInquiry = encodeURIComponent('¡Hola! Quiero consultar por el chop de Boca de 700 cc.')

export function StorefrontCatalog() {
  return (
    <div className="storefront">
      <div className="catalog-header"><StorefrontHeader /></div>
      <main className="shell catalog">
        <h1>Catálogo</h1>
        <article className="card">
          <img src={chop} alt="Chop de Boca con el escudo azul y amarillo en relieve" width={712} height={950} />
          <div>
            <h2>Chop de Boca</h2>
            <p>700 cc, vaso de aluminio y exterior impreso en 3D con escudo en relieve.</p>
            {demoMode ? <DemoCatalogRequest /> : whatsappUrl ? (
              <a className="button primary" href={whatsappUrl + '?text=' + productInquiry}>Consultar por WhatsApp</a>
            ) : (
              <Link className="button primary" to="/" hash="contacto">Ver contacto</Link>
            )}
          </div>
        </article>
      </main>
      <footer className="shell footer home-footer">
        <span>© NeonNova 3D</span>
        <Link to="/" hash="como-pedir">Cómo hacer un pedido</Link>
      </footer>
    </div>
  )
}
