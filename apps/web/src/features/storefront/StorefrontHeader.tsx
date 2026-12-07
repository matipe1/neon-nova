import { ShoppingCart } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { demoMode } from '@/lib/demoMode'
import { storefrontApiUrl } from './storefrontApi'
import { whatsappUrl } from './whatsapp'
import logo from './logo.png'

export function StorefrontHeader({ isHome = false, cartCount, onOpenCart, cartDisabled }: {
  isHome?: boolean
  cartCount: number
  onOpenCart?: () => void
  cartDisabled?: boolean
}) {
  const cartLabel = `Ver mi pedido (${cartCount})`
  const cartIcon = <><ShoppingCart size={20} aria-hidden="true" /><span aria-hidden="true">{cartCount}</span></>
  return (
    <header className="shell">
      <Link className="brand" to="/"><img src={logo} alt="" />NeonNova 3D</Link>
      <nav aria-label="Navegación principal">
        {isHome ? (
          <>
            <Link to="/catalogo">Catálogo</Link>
            <a href="#nosotros">Nosotros</a>
            <a href="#contacto">A medida</a>
          </>
        ) : (
          <>
            <Link to="/">Inicio</Link>
            <Link to="/" hash="como-pedir">Cómo pedir</Link>
            <Link to="/" hash="contacto">Contacto</Link>
          </>
        )}
        {!isHome && !demoMode && storefrontApiUrl && whatsappUrl && (
          <a href={whatsappUrl + '?text=' + encodeURIComponent('¡Hola! Quiero consultar por un trabajo a medida.')}
            target="_blank" rel="noopener noreferrer">Trabajos a medida</a>
        )}
      </nav>
      {cartCount > 0 && (onOpenCart ? (
        <button className="storefront-cart" type="button" aria-label={cartLabel} disabled={cartDisabled} onClick={onOpenCart}>
          {cartIcon}
        </button>
      ) : (
        <Link className="storefront-cart" aria-label={cartLabel} to="/catalogo" search={{ pedido: true }}>
          {cartIcon}
        </Link>
      ))}
    </header>
  )
}
