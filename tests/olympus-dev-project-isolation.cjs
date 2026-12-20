'use strict';
const fs = require('node:fs');
const html = fs.readFileSync('olympus-exchange.html', 'utf8');
const expectedUrl = 'https://hcozvaoriwnepkymkhkx.supabase.co';
const productionRef = 'xsmmjtbzplxswzaxufqx';
const urlMatch = html.match(/const SUPABASE_URL = '([^']+)'/);
const keyMatch = html.match(/const SUPABASE_PUBLISHABLE_KEY = '([^']+)'/);
if (!urlMatch || urlMatch[1] !== expectedUrl) throw new Error('Olympus sandbox must point only to the isolated development Supabase project.');
if (html.includes(productionRef) || html.includes('sb_secret_') || html.includes('service_role')) throw new Error('Production project references and privileged keys are forbidden in the sandbox browser bundle.');
if (!keyMatch || !keyMatch[1].startsWith('sb_publishable_')) throw new Error('Expected a Supabase publishable key; never ship a secret or service-role key.');
const refreshStart = html.indexOf('async function refreshPaper()');
const authStart = html.indexOf('function setAuthUI(session)');
const authEnd = html.indexOf("$('buy').onclick", authStart);
if (refreshStart < 0 || authStart < 0 || authEnd < 0) throw new Error('Expected account-session isolation handlers are missing.');
const refresh = html.slice(refreshStart, authStart);
const auth = html.slice(authStart, authEnd);
if (!refresh.includes('loadVersion=++paperLoadVersion') ||
    !refresh.includes('loadVersion!==paperLoadVersion') ||
    !refresh.includes('window.olympusSession?.user?.id!==uid')) {
  throw new Error('Paper-account refresh must reject stale responses and verify the active user ID.');
}
if (!auth.includes('paperLoadVersion++;cash=10000;holdings={}')) {
  throw new Error('Switching to guest or another account must clear the previous account balances and positions.');
}
const authListenerStart = html.indexOf('auth.onAuthStateChange(');
const authListenerEnd = html.indexOf('});', authListenerStart);
if (authListenerStart < 0 || authListenerEnd < 0 ||
    !html.slice(authListenerStart, authListenerEnd).includes('setTimeout(() => window.dispatchEvent')) {
  throw new Error('Auth-change UI/database work must be deferred until the Supabase auth callback returns.');
}
console.log('Development Supabase isolation, session privacy, and auth-callback safety assertions passed.');
