import { Link } from '@tanstack/react-router'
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
            <a href="#contacto">Contacto</a>
            <Link className="panel-link" to="/panel">Panel</Link>
          </>
        ) : (
          <>
            <Link to="/">Inicio</Link>
            <Link to="/" hash="como-pedir">Cómo pedir</Link>
            <Link to="/" hash="contacto">Contacto</Link>
          </>
        )}
      </nav>
    </header>
  )
}
