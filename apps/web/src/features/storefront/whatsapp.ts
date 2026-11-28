const number = import.meta.env.VITE_WHATSAPP_NUMBER?.trim()

export const whatsappUrl =
  number && /^[1-9][0-9]{6,14}$/.test(number) ? 'https://wa.me/' + number : undefined
