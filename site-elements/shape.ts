// juel-shape: shapes (::: shape).
import '../src/Display/Shape/Shape';
// The icons a shape can be (`type="users"`): this file is all of Juel such a page has, and without them each was a plain circle.
import Icons from 'bundle-text:../src/_CommonStyles/IconVars.less';

if (!document.getElementById('juel-icons')) {
    const style = document.createElement('style');
    style.id = 'juel-icons';
    style.textContent = Icons;
    document.head.append(style);
}
