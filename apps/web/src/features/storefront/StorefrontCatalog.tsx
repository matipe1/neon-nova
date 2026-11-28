import { Link } from '@tanstack/react-router'
import chop from './chop-boca.jpg'
import { StorefrontHeader } from './StorefrontHeader'
import { whatsappUrl } from './whatsapp'
import { demoMode } from '@/lib/demoMode'
import { DemoCatalogRequest } from './DemoCatalogRequest'
import { chopProduct } from '@/features/orders/orderProducts'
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
            <h2>{chopProduct.name}</h2>
            <p>{chopProduct.description}</p>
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
