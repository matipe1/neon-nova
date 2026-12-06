import { useLocation } from '@tanstack/react-router';
import { useState } from 'react';
import { NavItem } from './NavItem';

import {
  LayoutDashboard,
  Calculator,
  Wallet,
  ShoppingBag,
  Package,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Layers,
  Box,
  Tags,
  Bell,
  Settings,
  Users,
} from 'lucide-react';

export const Sidebar = ({ account }: { account?: React.ReactNode }) => {
  const [isInventoryOpen, setIsInventoryOpen] = useState(false);
  const location = useLocation();
  const isInventoryActive = location.pathname.startsWith('/inventory');

  return (
    <aside className="w-64 h-screen bg-zinc-950 border-r border-zinc-800/80 flex flex-col sticky top-0 select-none text-zinc-100">
      {/* Header / Brand */}
      <div className="p-5 flex items-center gap-3 border-b border-zinc-800/60">
        <img src={import.meta.env.BASE_URL + 'favicon.svg'} alt="" width={36} height={36} className="size-9 shrink-0" />
        <div className="flex flex-col min-w-0">
          <h1 className="text-base font-bold tracking-tight text-white truncate">
            Neon Nova
          </h1>
          <span className="text-xs text-zinc-400 truncate">Taller de Impresiones</span>
        </div>
      </div>

      {/* Main Navigation */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        <NavItem
          to="/panel"
          icon={LayoutDashboard}
          label="Inicio"
          exact={true} />

        <NavItem
          to="/calculator"
          icon={Calculator}
          label="Calculadora" />

        <NavItem
          to="/orders"
          icon={ShoppingBag}
          label="Pedidos" />

        <NavItem
          to="/customers"
          icon={Users}
          label="Clientes" />

        <NavItem
          to="/finances"
          icon={Wallet}
          label="Finanzas" />

        {/* Collapsible Section: Inventario */}
        <div>
          <button
            type="button"
            onClick={() => setIsInventoryOpen((prev) => !prev)}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-all duration-150 ${isInventoryActive
              ? 'text-white font-medium'
              : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900'
              }`}
          >
            <div className="flex items-center gap-3">
              <Package className="w-4 h-4" />
              <span>Inventario</span>
            </div>
            {isInventoryOpen || isInventoryActive
              ? (<ChevronDown className="w-4 h-4 text-zinc-500" />)
              : (<ChevronRight className="w-4 h-4 text-zinc-500" />)
            }
          </button>

          {(isInventoryOpen || isInventoryActive) && (
            <div className="ml-4 pl-3 mt-1 space-y-1 border-l border-zinc-800">
              <NavItem
                to="/inventory/products"
                icon={Tags}
                label="Productos" />

              <NavItem
                to="/inventory/filaments"
                icon={Layers}
                label="Filamentos" />

              <NavItem
                to="/inventory/supplies"
                icon={Box}
                label="Insumos" />

            </div>
          )}
        </div>

        {/* Secondary Links Separator */}
        <div className="pt-4 pb-1">
          <div className="h-px bg-zinc-800/80 mx-2" />
        </div>

        <NavItem
          to="/notifications"
          icon={Bell}
          label="Notificaciones" />

        <NavItem
          to="/settings"
          icon={Settings}
          label="Configuración" />
      </nav>

      {/* User Profile Footer */}
      <div className="p-3 border-t border-zinc-800/60">
        {account ? (
          <details className="group relative" onKeyDown={(event) => {
            if (event.key === 'Escape' && event.currentTarget.open) {
              event.currentTarget.open = false
              event.currentTarget.querySelector('summary')?.focus()
            }
          }}>
            <summary className="flex cursor-pointer list-none items-center gap-3 rounded-lg p-2 hover:bg-zinc-900/80 focus-visible:outline-2 focus-visible:outline-violet-400 [&::-webkit-details-marker]:hidden">
              <OperatorProfile />
              <ChevronUp className="size-4 shrink-0 text-zinc-400 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="absolute inset-x-0 bottom-full z-20 mb-2 rounded-lg border border-zinc-800 bg-zinc-900 p-1 shadow-lg">
              {account}
            </div>
          </details>
        ) : (
          <div className="flex items-center gap-3 p-2"><OperatorProfile /></div>
        )}
      </div>
    </aside>
  );
};

export default Sidebar;

function OperatorProfile() {
  return <>
    <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-purple-500/40 bg-purple-600/30 text-xs font-bold text-purple-300">OP</span>
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="truncate text-xs font-semibold text-white">Operador Taller</span>
      <span className="truncate text-[11px] text-zinc-400">Admin Mode</span>
    </span>
  </>
}
