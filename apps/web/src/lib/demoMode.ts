export const demoMode = import.meta.env.DEV && import.meta.env.MODE === 'demo'
  && ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)
