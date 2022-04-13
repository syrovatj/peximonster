import {Howl} from 'howler';

export let Game = {};

function computeSquare(x, y, n){
    var ratio = x / y;
    var ncols_float = Math.sqrt(n * ratio);
    var nrows_float = n / ncols_float;

    // Find best option filling the whole height
    var nrows1 = Math.ceil(nrows_float);
    var ncols1 = Math.ceil(n / nrows1);
    while (nrows1 * ratio < ncols1) {
        nrows1++;
        ncols1 = Math.ceil(n / nrows1);
    }
    var cell_size1 = y / nrows1;

    // Find best option filling the whole width
    var ncols2 = Math.ceil(ncols_float);
    var nrows2 = Math.ceil(n / ncols2);
    while (ncols2 < nrows2 * ratio) {
        ncols2++;
        nrows2 = Math.ceil(n / ncols2);
    }
    var cell_size2 = x / ncols2;

    // Find the best values
    var nrows, ncols, cell_size;
    if (cell_size1 < cell_size2) {
        nrows = nrows2;
        ncols = ncols2;
        cell_size = cell_size2;
    } else {
        nrows = nrows1;
        ncols = ncols1;
        cell_size = cell_size1;
    }
    return cell_size;
}

Array.prototype.shuffle = function () {
    var i = this.length, j, temp;
    if (i == 0) return this;
    while (--i) {
        j = Math.floor(Math.random() * (i + 1));
        temp = this[i];
        this[i] = this[j];
        this[j] = temp;
    }
    return this;
}

let sounds = null;
let state = {
    firstImage: null,
    secondImage: null,
    closeCardsTimeout: null
};
let elDescription = null;

Game.setElDescription = (val) => {
    elDescription = val;
}

Game.openCard = (e) => {
    let card = e.target;
    if(e.target.tagName == 'IMG'){
        console.log("Parent: ", e.target.parentNode)
        card = e.target.parentNode;
    }
    
    let img = card.firstChild;

    if(img.style.display == 'block'){
        console.log("Block");
        return;
    }
//    img.style.display = 'block';
// Hawl sound
    if(!card.getAttribute('key')){
        return;
    }
    console.log('Image key clicked: ', card.getAttribute('key'))
    sounds.play(card.getAttribute('key'));


    if(state.firstImage && state.secondImage && state.firstImage.active && state.secondImage.active){
        clearTimeout(state.closeCardsTimeout);
        state.firstImage.childNodes[0].style.display = 'none'; 
        state.secondImage.childNodes[0].style.display = 'none'; 
        state.firstImage = null;
        state.secondImage = null;
    }

    if(img.style.display == 'none'){
        img.style.display = 'block';
        console.log(card.getAttribute('text'));
        elDescription.innerHTML = card.getAttribute('text');

        let footerImageDiv = document.getElementById('footer__image');
        footerImageDiv.classList.remove('footer__image-silent');
        footerImageDiv.classList.add('footer__image-speak');

        if(!state.firstImage){ //vse zavrene
            state.firstImage = card;
            console.log('First image: ', state.firstImage);
        }else{ //prvni uz je otevreny
            state.secondImage = card;
            console.log('Second img:', state.secondImage)
            if(state.secondImage.style.display == 'none'){state.secondImage.style.display = 'block'}

            if(state.firstImage.getAttribute('key') == state.secondImage.getAttribute('key')){ //shoda
                state.firstImage.active = false;
                state.secondImage.active = false;
                state.firstImage = null;
                state.secondImage = null;
            }else{
                state.lock = true;
                state.closeCardsTimeout =
                setTimeout(()=>{
                        state.firstImage.childNodes[0].style.display = 'none'; 
                        state.secondImage.childNodes[0].style.display = 'none'; 
                        state.firstImage = null;
                        state.secondImage = null;
                        state.lock = false;
                }, 1500);
            }
        }
    }
}

Game.createSound = (data) => {
    sounds = new Howl({
        src: [data.sound_file]  //['./data/sounds/en-food.mp3']
        });
        data.collection.forEach((item) => {
            let a = [item[2], item[3], item[0]];
            console.log('Start stop arr: ', a)
            sounds._sprite[item[0].trim()] = [item[2], (item[3] - item[2])];
        })

}

Game.createElements = (elGame, data) => {
    console.log('Creating elements')
    let arr = [];

    let i = 0;
    data.collection.forEach(el => {
        console.log(el[1]);
        
        let div = document.createElement("div");
        let img = document.createElement("img");
        img.src = data.images + el[0].trim() + ".jpg";
        img.classList.add('cardImg');
        img.style.display = 'none';
        div.appendChild(img);
        div.setAttribute('key', el[0].trim());
        div.setAttribute('text', el[1].trim());
        div.classList.add('game__card');
        
        let div2 = div.cloneNode(true);
        arr.push(div);
        arr.push(div2);
        
        i++;
    });

    arr.shuffle();

    //let elGame = document.getElementById('game');
    let w = elGame.clientWidth;
    let h = elGame.clientHeight;
    let size = computeSquare(w, h, arr.length);
    size = size - 4;

    /*
    let w = screen.width;
    let h = screen.height;
    let a = w + h - 500;
    let s = a / 10;
    w = w / 4 - 10;
    h = (h - 150) / 6 - 10;

    let size = w < h ? w : h;
    */

    arr.forEach(d => {
        d.active = true;
        d.style.width = size + "px";
        d.style.height = size  + "px";
        elGame.append(d);
    });

    elGame.addEventListener('click', Game.openCard);
}

Game.getData = async (gameId) => {
    let url = "./data/" + gameId +".json"
    const response = await fetch(url, {
        method: 'GET',
        headers: {
            "Content-Type": "application/json",
            "cache-control": "no-cache"
        }
    })
    
    const data = await response.json();
    return data;
}