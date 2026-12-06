package auth

import (
	"context"
	"crypto/subtle"
	"errors"

	"github.com/coreos/go-oidc/v3/oidc"
	"golang.org/x/oauth2"
)

func googleSubject(
	ctx context.Context,
	config *oauth2.Config,
	verifier *oidc.IDTokenVerifier,
	code, nonce, proof string,
) (string, error) {
	token, err := config.Exchange(ctx, code, oauth2.VerifierOption(proof))
	if err != nil {
		return "", err
	}

	rawIDToken, ok := token.Extra("id_token").(string)
	if !ok || rawIDToken == "" {
		return "", errors.New("Google no devolvió un token de identidad")
	}

	identity, err := verifier.Verify(ctx, rawIDToken)
	if err != nil {
		return "", err
	}
	if subtle.ConstantTimeCompare([]byte(identity.Nonce), []byte(nonce)) != 1 {
		return "", errors.New("el token de identidad no corresponde al intento de inicio")
	}
	if identity.Subject == "" {
		return "", errors.New("el token de identidad no contiene sub")
	}

	return identity.Subject, nil
}
