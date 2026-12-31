---
title: Connect to a tunnel
description: For people who got a link, or a domain and a public key, from somebody who runs a tunnel. Which program to download, the command to start it, and the settings of the browser.
editUrl: false
---

Somebody runs a tunnel for you and sent you a link, or a domain and a public key. This page shows how to use it on Windows, macOS or Linux. It is for VayDNS tunnels. For DNSTT and Slipstream, see [Client setup](../../dnstm/client/). We have no app for phones.

## 1. What you need

- **The domain** of the tunnel, such as `t.example.com`.
- **The public key,** 64 digits and letters from `a` to `f`.
- **A login:** a user and a password. If the tunnel leads to SSH, it is a login for SSH. If it leads to a proxy, it is the login of the proxy.

**If you got a link** that begins with `dnst://`, it holds all of this, but `vaydns-client` does not read it. A link with readable parts looks like this:

```txt wrap
dnst://t.example.com/vaydns/ssh?pubkey=ab3f…c8&record-type=txt&user=anna&password=secret#my-tunnel
```

- `t.example.com` is the domain.
- `ssh` says that the tunnel leads to SSH. With `socks`, it leads to a proxy.
- The rest are names and values. The password ends before the `#`; what follows is only a name for the tunnel. A `%` with two digits or letters stands for another character, such as `%2B` for `+`.
- If there is `pk=` instead of a password, the login is an SSH key. Ask for the key file or for a password.

If your link has none of these parts, and only letters and digits after `dnst://`, ask for the readable one. The person who runs the server gets it with `sudo dnstm tunnel share -t TAG --readable`, and adds `--user USER --password-stdin` if the tunnel leads to SSH.

Keep the link private: whoever has it can use the tunnel.

## 2. Download the program

Get `vaydns-client` from the [releases page](https://github.com/net2share/vaydns/releases). On most Windows computers, the right file is `vaydns-client-windows-amd64.exe`. For others, see [Get the programs](../../vaydns/getting-started/#1-get-the-programs).

## 3. Start it

Open a terminal in the folder of the program. On Windows, open the folder, type `cmd` into the address bar, and press Enter. Then start it in one line, with your domain and your key:

```txt wrap
vaydns-client-windows-amd64.exe -udp 8.8.8.8:53 -pubkey PUBLIC_KEY -domain t.example.com -listen 127.0.0.1:7000
```

On macOS and Linux, rename the file to `vaydns-client`, and make it executable with `chmod +x vaydns-client` first:

```sh wrap
./vaydns-client -udp 8.8.8.8:53 -pubkey PUBLIC_KEY -domain t.example.com -listen 127.0.0.1:7000
```

When it is connected, it says `session … ready`. Leave the window open. If your link has a `record-type` other than `txt`, add it as a flag, such as `-record-type cname`. Do the same with `idle-timeout`, `keepalive` and `clientid-size`, if they are in your link. `dnstt-compat=true` becomes `-dnstt-compat`, without a value.

With `-udp`, your network can see the domain of the tunnel. [`-doh` and `-dot`](../../vaydns/client-flags/#transport) hide it.

## 4. Get a proxy for the browser

**If the tunnel leads to SSH,** open a second terminal, and log in with your user and password. Use your domain instead of `t.example.com` here, too. Windows 10 and 11 have `ssh`, too.

```sh wrap
ssh -N -D 127.0.0.1:1080 -o HostKeyAlias=t.example.com -p 7000 USER@127.0.0.1
```

The first time, it asks whether you trust the server; answer with `yes`. After the password, it prints nothing and keeps running. Leave this window open as well. The proxy for the browser is `127.0.0.1`, port `1080`.

**If the tunnel leads to a proxy without a login,** the proxy for the browser is `127.0.0.1`, port `7000`.

**If it leads to a proxy with a login,** the browser cannot use it: Chrome and Firefox cannot log in to such a proxy. Ask the person who runs the server for an SSH user, see [Browsing](../../vaydns/run-a-server/#browsing).

## 5. Set the browser

We describe Firefox, because it has a proxy setting of its own.

1. Open the settings, search for "proxy", and choose "Configure proxy".
2. Choose "Manual proxy configuration".
3. Set "SOCKS Host" to `127.0.0.1`, and "Port" to the port from section 4, `1080` or `7000`.
4. Choose "SOCKS v5", and tick "Proxy DNS when using SOCKS v5".

Now open a website. The first one can take some seconds. To browse without the tunnel again, set the proxy back to "No proxy".

## If it does not work

See [Troubleshooting](../../vaydns/troubleshooting/). The window of `vaydns-client` says what is wrong. Try another resolver first, for example `-udp 1.1.1.1:53`.

A tunnel does not make you anonymous: the person who runs the server can see which sites you open. See [What it does not hide](../how-it-works/#what-it-does-not-hide).
