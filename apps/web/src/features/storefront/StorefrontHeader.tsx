import { Link } from '@tanstack/react-router'
import { demoMode } from '@/lib/demoMode'
import { storefrontApiUrl } from './storefrontApi'
import { whatsappUrl } from './whatsapp'
import logo from './logo.png'

export function StorefrontHeader({ isHome = false }: { isHome?: boolean }) {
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
    </header>
  )
}
