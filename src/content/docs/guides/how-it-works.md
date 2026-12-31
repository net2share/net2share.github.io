---
title: How a DNS tunnel works
description: What a DNS tunnel does step by step, what you need to run one, and what it does not hide.
editUrl: false
---

1. An app sends its traffic to the tunnel client, through a port on the same computer.
2. The client puts the data into DNS queries for names below the tunnel's domain, and sends them to a recursive resolver.
3. The resolver passes the queries on to the name server of that domain, which is the tunnel server. So your computer only talks to the resolver, not to the tunnel server.
4. The tunnel server takes the data out and hands it to a proxy or another service, which connects to the internet. The answers come back inside the DNS responses.

## What you need

- A server with free internet access.
- A domain with two DNS records: an A record with the address of the server, and an NS record that sends the queries for the tunnel's domain to this server. See [DNS zone](../../vaydns/dns-setup/#dns-zone).

[DNSTM](../../dnstm/) does the rest on the server: keys, services, firewall rules and a proxy. [Run a server](../../vaydns/run-a-server/) shows the steps. If you want to set up each part by hand, begin with [VayDNS](../../vaydns/getting-started/).

**A server on a restricted network** can use a tunnel too: run the client on it, as on any other computer. Its downloads are fast then, and its uploads slow. For fast uploads, add a [reverse tunnel](../../dnstm/reverse/). A reverse tunnel might also help when the restricted server cannot reach any DNS resolver itself, because it only has to answer the queries that arrive.

## What it does not hide

**A DNS tunnel does not make you anonymous.**

- Somebody who watches your network can often notice that you use one, because it sends many unusual DNS queries. With plain DNS, they also see the domain of the tunnel.
- DNS over HTTPS or TLS hides the domain from your network, but the amount of traffic can still show that you use a tunnel. Slipstream can only use plain DNS.
- The resolver and everybody between it and the tunnel server always see the domain.
- Whoever runs the tunnel server can see which sites you connect to, and everything that is not encrypted, such as pages without HTTPS. So use a server of somebody you trust.
