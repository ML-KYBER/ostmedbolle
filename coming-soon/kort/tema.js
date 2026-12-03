try {
  if (localStorage.getItem('bmo-mode') === 'dark') {
    document.documentElement.classList.add('dark');
    document.querySelector('meta[name="theme-color"]').content = '#141B2F';
  }
} catch (e) {}
