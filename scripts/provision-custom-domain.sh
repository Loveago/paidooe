#!/usr/bin/env bash
# Safe, atomic Nginx + Certbot provisioning script for Toppify custom storefront domains.
# Install to: /usr/local/bin/toppify-domain-provision (chmod 750, owner root)
# Never modifies any primary platform Nginx config. Rolls back automatically if nginx -t fails.

set -euo pipefail

ACTION="${1:-}"
DOMAIN="${2:-}"
SLUG="${3:-}"
WWW_MODE="${4:-with-www}"

DOMAIN_REGEX='^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*\.[a-z]{2,63}$'
SLUG_REGEX='^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$'

fail_json() {
  local msg="$1"
  echo "{\"ok\":false,\"error\":$(printf '%s' "$msg" | python3 -c 'import json,sys; print(json.dumps(sys.stdin.read()))')}" >&2
  exit 1
}

if [[ ! "$DOMAIN" =~ $DOMAIN_REGEX ]]; then
  fail_json "Invalid domain format."
fi

# Block reserved platform domains
case "$DOMAIN" in
  topiphy.com|*.topiphy.com|topit9.com|*.topit9.com|localhost|*.localhost)
    fail_json "Reserved platform domain cannot be modified."
    ;;
esac

CONF_NAME="storefront-custom-${DOMAIN}.conf"
AVAIL_PATH="/etc/nginx/sites-available/${CONF_NAME}"
ENABLED_PATH="/etc/nginx/sites-enabled/${CONF_NAME}"
CERTBOT_EMAIL="${CERTBOT_EMAIL:-admin@topiphy.com}"

rollback_conf() {
  rm -f "$ENABLED_PATH" "$AVAIL_PATH"
  nginx -t >/dev/null 2>&1 && systemctl reload nginx >/dev/null 2>&1 || true
}

if [[ "$ACTION" == "remove" ]]; then
  rm -f "$ENABLED_PATH" "$AVAIL_PATH"
  if nginx -t >/dev/null 2>&1; then
    systemctl reload nginx
  else
    fail_json "Nginx config test failed after removing ${CONF_NAME}."
  fi
  echo "{\"ok\":true,\"removed\":\"${DOMAIN}\"}"
  exit 0
fi

if [[ "$ACTION" != "provision" ]]; then
  fail_json "Unknown action: ${ACTION}"
fi

if [[ ! "$SLUG" =~ $SLUG_REGEX ]]; then
  fail_json "Invalid storefront slug format."
fi

NGINX_DOMAIN_SECRET="${NGINX_DOMAIN_SECRET:-}"
if [[ ${#NGINX_DOMAIN_SECRET} -lt 16 ]]; then
  fail_json "NGINX_DOMAIN_SECRET is missing or too short."
fi

mkdir -p /var/www/certbot

# Backup existing custom vhost (if re-verifying) so we can restore on failure
BACKUP_FILE=""
if [[ -f "$AVAIL_PATH" ]]; then
  BACKUP_FILE="$(mktemp)"
  cp "$AVAIL_PATH" "$BACKUP_FILE"
fi

SERVER_NAMES="$DOMAIN"
CERT_ARGS=(-d "$DOMAIN")
if [[ "$WWW_MODE" == "with-www" ]]; then
  SERVER_NAMES="$DOMAIN www.$DOMAIN"
  CERT_ARGS=(-d "$DOMAIN" -d "www.$DOMAIN")
fi

cat > "$AVAIL_PATH" <<EOF
# Managed automatically by toppify-domain-provision for storefront slug: ${SLUG}
server {
    listen 80;
    listen [::]:80;
    server_name ${SERVER_NAMES};

    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header X-Storefront-Slug "${SLUG}";
        proxy_set_header X-Custom-Domain "${DOMAIN}";
        proxy_set_header X-Nginx-Domain-Secret "${NGINX_DOMAIN_SECRET}";
        proxy_cache_bypass \$http_upgrade;
    }
}
EOF

ln -sf "$AVAIL_PATH" "$ENABLED_PATH"

# Safety gate #1: verify nginx -t before touching live traffic
if ! nginx -t >/dev/null 2>&1; then
  if [[ -n "$BACKUP_FILE" && -f "$BACKUP_FILE" ]]; then
    mv "$BACKUP_FILE" "$AVAIL_PATH"
    ln -sf "$AVAIL_PATH" "$ENABLED_PATH"
  else
    rollback_conf
  fi
  fail_json "Generated Nginx config failed nginx -t. Rolled back safely; main site untouched."
fi

systemctl reload nginx

# Run Certbot non-interactively
if ! certbot --nginx "${CERT_ARGS[@]}" --non-interactive --agree-tos --redirect --email "$CERTBOT_EMAIL" >/dev/null 2>&1; then
  # If with-www failed, retry apex-only cleanly
  if [[ "$WWW_MODE" == "with-www" ]]; then
    if ! certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --redirect --email "$CERTBOT_EMAIL" >/dev/null 2>&1; then
      if [[ -n "$BACKUP_FILE" && -f "$BACKUP_FILE" ]]; then
        mv "$BACKUP_FILE" "$AVAIL_PATH"
      else
        rollback_conf
      fi
      fail_json "Certbot SSL issuance failed for ${DOMAIN}. Ensure DNS points to 5.183.35.186 and Cloudflare proxy is OFF (grey cloud)."
    fi
    SSL_DOMAINS="[\"${DOMAIN}\"]"
  else
    if [[ -n "$BACKUP_FILE" && -f "$BACKUP_FILE" ]]; then
      mv "$BACKUP_FILE" "$AVAIL_PATH"
    else
      rollback_conf
    fi
    fail_json "Certbot SSL issuance failed for ${DOMAIN}. Ensure DNS points to 5.183.35.186 and Cloudflare proxy is OFF (grey cloud)."
  fi
else
  if [[ "$WWW_MODE" == "with-www" ]]; then
    SSL_DOMAINS="[\"${DOMAIN}\",\"www.${DOMAIN}\"]"
  else
    SSL_DOMAINS="[\"${DOMAIN}\"]"
  fi
fi

# Safety gate #2: verify nginx -t after Certbot edits the vhost
if ! nginx -t >/dev/null 2>&1; then
  if [[ -n "$BACKUP_FILE" && -f "$BACKUP_FILE" ]]; then
    mv "$BACKUP_FILE" "$AVAIL_PATH"
  else
    rollback_conf
  fi
  fail_json "Nginx config test failed after Certbot ran. Rolled back safely; main site untouched."
fi

systemctl reload nginx
[[ -n "$BACKUP_FILE" && -f "$BACKUP_FILE" ]] && rm -f "$BACKUP_FILE"

EXPIRES_AT=""
CERT_FILE="/etc/letsencrypt/live/${DOMAIN}/cert.pem"
if [[ -f "$CERT_FILE" ]]; then
  EXPIRES_AT="$(openssl x509 -enddate -noout -in "$CERT_FILE" 2>/dev/null | cut -d= -f2 || true)"
fi

echo "{\"ok\":true,\"sslDomains\":${SSL_DOMAINS},\"expiresAt\":$(printf '%s' "$EXPIRES_AT" | python3 -c 'import json,sys; s=sys.stdin.read().strip(); print(json.dumps(s if s else None))')}"
