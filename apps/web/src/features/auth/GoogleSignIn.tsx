import googleSignIn from './google-sign-in.svg'

export function GoogleSignIn() {
  return (
    <a
      className="inline-flex min-h-11 w-full items-center justify-center gap-3 rounded-full border border-[#747775] bg-white px-4 py-2.5 text-center text-sm font-semibold text-[#1f1f1f] hover:bg-[#f8f9fa] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-700"
      href="/api/auth/google"
    >
      <img alt="" width="18" height="18" className="size-[18px] shrink-0" src={googleSignIn} />
      Ingresar con Google
    </a>
  )
}
