import { Link } from '@tanstack/react-router'
import { ArrowUp } from 'lucide-react'
import logo from './logo.png'
import './footer.css'

export function StorefrontFooter() {
  return (
    <footer className="landing-footer">
      <div className="shell">
        <div className="landing-footer-main">
          <Link className="brand" to="/"><img src={logo} alt="" width={44} height={44} />NeonNova 3D</Link>
          <nav aria-label="Navegación del pie de página">
            <Link to="/catalogo">Catálogo</Link>
            <Link to="/" hash="como-pedir">Cómo pedir</Link>
            <Link to="/" hash="personalizados">Trabajos a medida</Link>
          </nav>
        </div>
        <div className="landing-footer-bottom">
          <small>© NeonNova 3D</small>
          <a href="#inicio">Volver arriba <ArrowUp aria-hidden="true" size={16} /></a>
        </div>
      </div>
    </footer>
  )
}
