/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Outfit"', 'system-ui', 'sans-serif'],
        sans: ['"DM Sans"', 'system-ui', 'sans-serif'],
      },
      colors: {
        mento: {
          ink: '#14181f',
          muted: '#6b7280',
          soft: '#9ca3af',
          blue: '#3b82f6',
          sky: '#60a5fa',
          mint: '#86efac',
          rose: '#fda4af',
          glass: 'rgba(255,255,255,0.58)',
        },
      },
      boxShadow: {
        glass: '0 8px 32px rgba(15, 23, 42, 0.08)',
        soft: '0 4px 24px rgba(15, 23, 42, 0.06)',
      },
      borderRadius: {
        '4xl': '2rem',
      },
      backdropBlur: {
        glass: '28px',
      },
    },
  },
  plugins: [],
};
