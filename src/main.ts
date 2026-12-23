import '@fontsource-variable/atkinson-hyperlegible-next';
import '@fontsource-variable/rokkitt';
import './styles/tokens.css';
import { mount } from 'svelte';
import App from './App.svelte';
import { Auth } from './state/auth.svelte';

const auth = new Auth();
void auth.start();

mount(App, { target: document.getElementById('app')!, props: { auth } });
