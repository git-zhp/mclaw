const tailwindcss = require('tailwindcss');
const postcss = require('postcss');

const config = {
  content: [{ raw: '<div className="bg-[length:16px_16px] bg-[right_12px_center] bg-no-repeat"></div>' }],
  theme: { extend: {} },
  plugins: [],
};

postcss([tailwindcss(config)])
  .process('@tailwind utilities;', { from: undefined })
  .then(result => {
    console.log(result.css);
  });
