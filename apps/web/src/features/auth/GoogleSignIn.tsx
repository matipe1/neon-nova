import googleSignIn from './google-sign-in.svg'

export function GoogleSignIn() {
  return (
    <a
      className="inline-flex max-w-full rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-700"
      href="/api/auth/google"
    >
      <img
        alt="Ingresar con Google"
        className="block max-w-full"
        src={googleSignIn}
      />
    </a>
  )
}